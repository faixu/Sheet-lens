import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  ANALYSIS_RESPONSE_JSON_SCHEMA,
  ANALYSIS_SYSTEM_INSTRUCTION,
  buildAnalysisPrompt,
  sanitizeSchemaForPrompt,
  validateAnalysisPlan,
} from './src/services/aiPromptSchema.ts';
import type { SchemaSummary } from './src/types/analysis.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getServerAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      serverKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/analyze', async (req, res) => {
    try {
      const ai = getServerAiClient();
      if (!ai) {
        return res.status(401).json({
          code: 'NO_SERVER_KEY',
          error: 'Server GEMINI_API_KEY is not configured. Enter your API key in Settings.',
        });
      }

      const body = req.body as {
        schemaSummary?: SchemaSummary;
        userQuery?: string;
        retryContext?: { badCode: string; errorMessage: string };
      };

      if (!body?.schemaSummary || typeof body.userQuery !== 'string' || !body.userQuery.trim()) {
        return res.status(400).json({ error: 'Invalid analysis request payload.' });
      }

      const safeSchema = sanitizeSchemaForPrompt(body.schemaSummary);
      const prompt = buildAnalysisPrompt(safeSchema, body.userQuery.trim(), body.retryContext);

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
        return res.status(502).json({ error: 'Model returned an empty response.' });
      }

      const parsed = JSON.parse(text) as unknown;
      const plan = validateAnalysisPlan(parsed);
      return res.json(plan);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error.';
      const status = message.includes('PERMISSION_DENIED')
        ? 403
        : message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;
      return res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SheetLens server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
