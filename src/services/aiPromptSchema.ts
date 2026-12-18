import type { AnalysisPlan, SchemaSummary } from '../types/analysis';

export const ANALYSIS_SYSTEM_INSTRUCTION = `You are a deterministic spreadsheet data engineer.
You receive ONLY a worksheet schema summary (column names, inferred types, min/max/unique/null stats, and up to 5 sample rows) plus a natural-language user request.
You NEVER compute aggregations yourself from the 5 sample rows. Instead, you write pure, defensive JavaScript transformation code that runs in the browser against 100% of the parsed rows.

Rules for "transformCode":
1. Write ONLY the body of a JavaScript function that receives a single parameter named "rows" (an Array<Record<string, any>>).
2. Return an object with exact shape: { resultRows: Array<Record<string, any>>, kpis: Array<{ label: string, value: string | number }> }.
3. Always guard against null, undefined, empty strings, NaN, and division by zero!
   - When summing or calculating numeric columns, use a safe helper like: const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(String(v ?? '').replace(/[$,%\\s]/g, '')) || 0);
   - Wait: only treat missing/null cells appropriately when counting nulls or computing averages (ignore nulls in averages unless requested).
4. Round calculated decimals cleanly (e.g. Math.round(val * 100) / 100 or Number(val.toFixed(2))) so numbers remain numeric in resultRows for sorting and charting!
   - Keep numeric columns in resultRows as actual JS numbers (not formatted "$1,234" strings) so Recharts and numeric sorting work cleanly.
   - Format KPI values nicely as readable strings or numbers (e.g. "$142,850" or "24.6%" or 120), up to 4 KPIs.
5. Make sure "chartConfig.xKey" and every entry in "chartConfig.yKeys" EXACTLY match property names present on the objects inside "resultRows".
   - Choose chartConfig.type from 'bar' | 'line' | 'area' | 'pie' | 'none'. Use 'line' or 'area' for time series, 'bar' for category comparisons, 'pie' for small share breakdowns (<= 8 slices), or 'none' if purely tabular/KPI.
6. Provide "excelEquivalent" showing the concise Excel formula(s) or PivotTable setup that mirrors the logic for user verification.
7. Keep "explanation" to 2-3 clear, plain-English sentences describing how the calculation works.`;

export const ANALYSIS_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Short, clear title for the analysis.',
    },
    explanation: {
      type: 'string',
      description: '2-3 sentence plain-English explanation of what the analysis computes.',
    },
    transformCode: {
      type: 'string',
      description:
        'Pure JavaScript function body accepting `rows` and returning `{ resultRows, kpis }`.',
    },
    chartConfig: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['bar', 'line', 'area', 'pie', 'none'],
        },
        xKey: {
          type: 'string',
          description: 'Exact key in resultRows for the X-axis or category.',
        },
        yKeys: {
          type: 'array',
          items: { type: 'string' },
          description: 'Exact numeric keys in resultRows to plot on the Y-axis.',
        },
        title: {
          type: 'string',
          description: 'Chart title.',
        },
      },
      required: ['type', 'xKey', 'yKeys', 'title'],
    },
    excelEquivalent: {
      type: 'string',
      description: 'Equivalent Excel formula or PivotTable configuration.',
    },
  },
  required: ['title', 'explanation', 'transformCode', 'chartConfig', 'excelEquivalent'],
};

/**
 * Strictly strips any excess rows so only metadata + 5 sample rows can ever be serialized.
 */
export function sanitizeSchemaForPrompt(schema: SchemaSummary): SchemaSummary {
  return {
    sheetName: schema.sheetName,
    rowCount: schema.rowCount,
    columnCount: schema.columnCount,
    columns: schema.columns.map((c) => ({
      name: c.name,
      type: c.type,
      min: c.min,
      max: c.max,
      uniqueCount: c.uniqueCount,
      nullCount: c.nullCount,
    })),
    sampleRows: schema.sampleRows.slice(0, 5),
  };
}

export function buildAnalysisPrompt(
  schema: SchemaSummary,
  userQuery: string,
  retryContext?: { badCode: string; errorMessage: string }
): string {
  const safeSchema = sanitizeSchemaForPrompt(schema);

  const base = [
    `Active Sheet: "${safeSchema.sheetName}"`,
    `Total Rows: ${safeSchema.rowCount} | Total Columns: ${safeSchema.columnCount}`,
    '',
    'Column Schema & Statistics:',
    JSON.stringify(safeSchema.columns, null, 2),
    '',
    'First 5 Sample Rows (schema preview only):',
    JSON.stringify(safeSchema.sampleRows, null, 2),
    '',
    `User Request: ${userQuery}`,
  ];

  if (retryContext) {
    base.push(
      '',
      'PREVIOUS ATTEMPT FAILED IN BROWSER EXECUTION. Fix the JavaScript transformCode and ensure chartConfig keys match resultRows:',
      `Runtime Error: ${retryContext.errorMessage}`,
      `Previous transformCode:\n${retryContext.badCode}`
    );
  }

  return base.join('\n');
}

export function validateAnalysisPlan(raw: unknown): AnalysisPlan {
  if (!raw || typeof raw !== 'object') {
    throw new Error('AI response was not a valid JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'Data Analysis';
  const explanation =
    typeof obj.explanation === 'string' && obj.explanation.trim()
      ? obj.explanation.trim()
      : 'Computed aggregation across all rows in the active worksheet.';
  const transformCode = typeof obj.transformCode === 'string' ? obj.transformCode : '';
  if (!transformCode.trim()) {
    throw new Error('AI response did not include transformCode.');
  }

  const rawChart = (obj.chartConfig && typeof obj.chartConfig === 'object'
    ? obj.chartConfig
    : {}) as Record<string, unknown>;
  const allowedChartTypes = new Set(['bar', 'line', 'area', 'pie', 'none']);
  const chartType =
    typeof rawChart.type === 'string' && allowedChartTypes.has(rawChart.type)
      ? (rawChart.type as AnalysisPlan['chartConfig']['type'])
      : 'none';

  const chartConfig: AnalysisPlan['chartConfig'] = {
    type: chartType,
    xKey: typeof rawChart.xKey === 'string' ? rawChart.xKey : '',
    yKeys: Array.isArray(rawChart.yKeys)
      ? rawChart.yKeys.filter((k): k is string => typeof k === 'string')
      : [],
    title: typeof rawChart.title === 'string' && rawChart.title.trim() ? rawChart.title.trim() : title,
  };

  const excelEquivalent =
    typeof obj.excelEquivalent === 'string' && obj.excelEquivalent.trim()
      ? obj.excelEquivalent.trim()
      : 'PivotTable aggregation over the active sheet range.';

  return {
    title,
    explanation,
    transformCode,
    chartConfig,
    excelEquivalent,
  };
}
