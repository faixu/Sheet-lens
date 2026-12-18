import { GoogleGenAI } from '@google/genai';
import type {
  AnalysisPlan,
  AnalysisStage,
  ExecutionResult,
  SchemaSummary,
} from '../types/analysis';
import { executeTransformCode } from '../utils/sandboxRunner';
import {
  ANALYSIS_RESPONSE_JSON_SCHEMA,
  ANALYSIS_SYSTEM_INSTRUCTION,
  buildAnalysisPrompt,
  sanitizeSchemaForPrompt,
  validateAnalysisPlan,
} from './aiPromptSchema';

export const LOCAL_API_KEY_STORAGE = 'sheetlens_gemini_api_key';

export class MissingApiKeyError extends Error {
  constructor(
    message = 'No Gemini API key is configured. Add your API key in Settings to run analyses.'
  ) {
    super(message);
    this.name = 'MissingApiKeyError';
  }
}

export interface ApiKeyStatus {
  source: 'local' | 'env' | 'server' | 'none';
  hasLocalKey: boolean;
  hasEnvKey: boolean;
  hasServerKey: boolean;
}

export function getStoredLocalApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(LOCAL_API_KEY_STORAGE)?.trim() || '';
  } catch {
    return '';
  }
}

export function setStoredLocalApiKey(key: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = key.trim();
  if (trimmed) {
    window.localStorage.setItem(LOCAL_API_KEY_STORAGE, trimmed);
  } else {
    window.localStorage.removeItem(LOCAL_API_KEY_STORAGE);
  }
}

export function getEnvViteApiKey(): string {
  try {
    return (import.meta.env?.VITE_GEMINI_API_KEY as string | undefined)?.trim() || '';
  } catch {
    return '';
  }
}

export async function checkServerKeyAvailability(): Promise<boolean> {
  try {
    const res = await fetch('/api/health', { method: 'GET' });
    if (!res.ok) return false;
    const data = (await res.json()) as { serverKeyConfigured?: boolean };
    return Boolean(data.serverKeyConfigured);
  } catch {
    return false;
  }
}

export async function getApiKeyStatus(): Promise<ApiKeyStatus> {
  const local = getStoredLocalApiKey();
  const env = getEnvViteApiKey();
  const server = await checkServerKeyAvailability();

  let source: ApiKeyStatus['source'] = 'none';
  if (local) source = 'local';
  else if (env) source = 'env';
  else if (server) source = 'server';

  return {
    source,
    hasLocalKey: Boolean(local),
    hasEnvKey: Boolean(env),
    hasServerKey: server,
  };
}

async function callGeminiDirect(
  apiKey: string,
  schema: SchemaSummary,
  userQuery: string,
  retryContext?: { badCode: string; errorMessage: string }
): Promise<AnalysisPlan> {
  const ai = new GoogleGenAI({ apiKey });
  const prompt = buildAnalysisPrompt(schema, userQuery, retryContext);

  const interaction = await ai.interactions.create({
    model: 'gemini-3.5-flash-lite',
    input: prompt,
    system_instruction: ANALYSIS_SYSTEM_INSTRUCTION,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: ANALYSIS_RESPONSE_JSON_SCHEMA,
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }

  const parsed = JSON.parse(text) as unknown;
  return validateAnalysisPlan(parsed);
}

async function callServerAnalyze(
  schema: SchemaSummary,
  userQuery: string,
  retryContext?: { badCode: string; errorMessage: string }
): Promise<AnalysisPlan> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);

  let response: Response;
  try {
    response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        schemaSummary: sanitizeSchemaForPrompt(schema),
        userQuery,
        retryContext,
      }),
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Analysis request timed out. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 401 || response.status === 404) {
    const body = (await response.json().catch(() => ({}))) as { code?: string; error?: string };
    if (body.code === 'NO_SERVER_KEY' || response.status === 404) {
      throw new MissingApiKeyError();
    }
    throw new Error(body.error || 'Analysis service unavailable.');
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Request failed (${response.status}).`);
  }

  const data = (await response.json()) as unknown;
  return validateAnalysisPlan(data);
}

async function requestAnalysisPlan(
  schema: SchemaSummary,
  userQuery: string,
  retryContext?: { badCode: string; errorMessage: string }
): Promise<AnalysisPlan> {
  const clientKey = getStoredLocalApiKey() || getEnvViteApiKey();
  if (clientKey) {
    return callGeminiDirect(clientKey, schema, userQuery, retryContext);
  }
  return callServerAnalyze(schema, userQuery, retryContext);
}

export interface RunAnalysisOutcome {
  plan: AnalysisPlan;
  result: ExecutionResult;
  retried: boolean;
}

/**
 * Generates deterministic JS logic from schema-only metadata (max 5 sample rows),
 * executes it locally across 100% of rows, and performs 1 silent self-correction
 * retry if execution fails.
 */
export async function runSchemaOnlyAnalysis(
  schema: SchemaSummary,
  fullRows: Record<string, unknown>[],
  userQuery: string,
  onStageChange?: (stage: AnalysisStage) => void
): Promise<RunAnalysisOutcome> {
  const safeSchema = sanitizeSchemaForPrompt(schema);

  onStageChange?.('generating');
  let plan = await requestAnalysisPlan(safeSchema, userQuery);

  onStageChange?.('executing');
  try {
    const result = executeTransformCode(plan.transformCode, fullRows);
    return { plan, result, retried: false };
  } catch (firstError) {
    const errMsg =
      firstError instanceof Error ? firstError.message : String(firstError);

    // One silent self-correction retry sending back only the runtime error and bad code
    onStageChange?.('retrying');
    plan = await requestAnalysisPlan(safeSchema, userQuery, {
      badCode: plan.transformCode,
      errorMessage: errMsg,
    });

    onStageChange?.('executing');
    const retryResult = executeTransformCode(plan.transformCode, fullRows);
    return { plan, result: retryResult, retried: true };
  }
}
