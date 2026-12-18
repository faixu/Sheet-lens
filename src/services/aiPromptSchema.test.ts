import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnalysisPrompt,
  sanitizeSchemaForPrompt,
  validateAnalysisPlan,
} from './aiPromptSchema';
import type { SchemaSummary } from '../types/analysis';

test('sanitizeSchemaForPrompt strictly caps sampleRows at 5 rows', () => {
  const manyRows = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, val: i * 10 }));
  const schema: SchemaSummary = {
    sheetName: 'Transactions',
    rowCount: 50,
    columnCount: 2,
    columns: [
      { name: 'id', type: 'number', min: 1, max: 50, uniqueCount: 50, nullCount: 0 },
      { name: 'val', type: 'number', min: 0, max: 490, uniqueCount: 50, nullCount: 0 },
    ],
    sampleRows: manyRows,
  };

  const sanitized = sanitizeSchemaForPrompt(schema);
  assert.equal(sanitized.sampleRows.length, 5);
  assert.equal(sanitized.rowCount, 50);

  const prompt = buildAnalysisPrompt(schema, 'Sum val');
  assert.ok(prompt.includes('Total Rows: 50'));
  assert.ok(!prompt.includes('"id": 6'));
});

test('validateAnalysisPlan normalizes valid plan and rejects missing transformCode', () => {
  const valid = validateAnalysisPlan({
    title: 'Revenue by Region',
    explanation: 'Groups revenue by region.',
    transformCode: 'return { resultRows: [], kpis: [] };',
    chartConfig: { type: 'bar', xKey: 'Region', yKeys: ['Revenue'], title: 'Revenue' },
    excelEquivalent: '=SUMIFS(...)',
  });
  assert.equal(valid.chartConfig.type, 'bar');

  assert.throws(
    () => validateAnalysisPlan({ title: 'Bad', transformCode: '' }),
    /did not include transformCode/
  );
});
