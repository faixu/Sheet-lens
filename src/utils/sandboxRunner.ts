import type { ExecutionResult, KpiMetric } from '../types/analysis';

/**
 * Normalizes LLM-generated transformCode so that whether the model returns:
 * - a pure function body ("const grouped = ...; return { resultRows, kpis };")
 * - an arrow function ("(rows) => { ... }")
 * - or a function declaration ("function transform(rows) { ... }")
 * it compiles cleanly into an executable function accepting `rows`.
 */
export function normalizeTransformBody(rawCode: string): string {
  const trimmed = rawCode.trim();
  if (!trimmed) {
    throw new Error('Generated transformCode is empty.');
  }

  // Strip accidental markdown code fences
  const withoutFences = trimmed
    .replace(/^```(?:javascript|js|typescript|ts)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  // Case 1: Arrow function `(rows) => { ... }` or `rows => { ... }`
  const arrowBlockMatch = /^(?:\(\s*[a-zA-Z_$][\w$]*\s*\)|[a-zA-Z_$][\w$]*)\s*=>\s*\{([\s\S]*)\};?$/.exec(
    withoutFences
  );
  if (arrowBlockMatch) {
    return arrowBlockMatch[1].trim();
  }

  // Case 2: Arrow expression `(rows) => ({ ... })`
  const arrowExprMatch = /^(?:\(\s*[a-zA-Z_$][\w$]*\s*\)|[a-zA-Z_$][\w$]*)\s*=>\s*([\s\S]*);?$/.exec(
    withoutFences
  );
  if (arrowExprMatch) {
    return `return (${arrowExprMatch[1].trim()});`;
  }

  // Case 3: Function declaration `function(rows) { ... }` or `function name(rows) { ... }`
  const fnDeclMatch = /^function(?:\s+[a-zA-Z_$][\w$]*)?\s*\(\s*[a-zA-Z_$][\w$]*\s*\)\s*\{([\s\S]*)\};?$/.exec(
    withoutFences
  );
  if (fnDeclMatch) {
    return fnDeclMatch[1].trim();
  }

  return withoutFences;
}

function sanitizeCellValue(val: unknown): unknown {
  if (val === undefined) return null;
  if (typeof val === 'number') {
    if (Number.isNaN(val) || !Number.isFinite(val)) return null;
    return Math.round(val * 10000) / 10000;
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  }
  return val;
}

function validateAndSanitizeOutput(rawOutput: unknown): ExecutionResult {
  if (!rawOutput || typeof rawOutput !== 'object') {
    throw new Error(
      'Transform function must return an object { resultRows, kpis }.'
    );
  }

  const record = rawOutput as Record<string, unknown>;
  if (!Array.isArray(record.resultRows)) {
    throw new Error(
      'Transform output is missing a valid "resultRows" array.'
    );
  }

  const resultRows: Record<string, unknown>[] = record.resultRows.map((row, idx) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error(`Row ${idx} in resultRows must be a plain object.`);
    }
    const cleanRow: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
      cleanRow[k] = sanitizeCellValue(v);
    }
    return cleanRow;
  });

  const kpisRaw = Array.isArray(record.kpis) ? record.kpis : [];
  const kpis: KpiMetric[] = kpisRaw
    .filter((k): k is Record<string, unknown> => Boolean(k && typeof k === 'object'))
    .slice(0, 6)
    .map((k) => {
      const label = k.label !== undefined ? String(k.label) : 'Metric';
      const val = k.value;
      const sanitizedVal =
        typeof val === 'number'
          ? Number.isFinite(val)
            ? Math.round(val * 100) / 100
            : 'N/A'
          : val !== undefined && val !== null
            ? String(val)
            : '—';
      return { label, value: sanitizedVal };
    });

  return { resultRows, kpis };
}

/**
 * Executes LLM-generated transformation code safely in the browser against
 * 100% of the parsed rows (shallow-cloned to preserve source immutability).
 */
export function executeTransformCode(
  transformCode: string,
  rows: Record<string, unknown>[]
): ExecutionResult {
  const body = normalizeTransformBody(transformCode);

  let fn: (rows: Record<string, unknown>[]) => unknown;
  try {
    fn = new Function('rows', `'use strict';\n${body}`) as (
      rows: Record<string, unknown>[]
    ) => unknown;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Syntax error in generated transformCode: ${message}`);
  }

  // Shallow-clone rows so transformations cannot mutate React state
  const clonedRows = rows.map((row) => ({ ...row }));

  let output: unknown;
  try {
    output = fn(clonedRows);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Runtime error while executing transformCode: ${message}`);
  }

  return validateAndSanitizeOutput(output);
}
