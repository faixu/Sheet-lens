export type ColumnType = 'number' | 'string' | 'date' | 'boolean';

export interface ColumnSchema {
  name: string;
  type: ColumnType;
  min: string | number | null;
  max: string | number | null;
  uniqueCount: number;
  nullCount: number;
}

export interface SchemaSummary {
  sheetName: string;
  rowCount: number;
  columnCount: number;
  columns: ColumnSchema[];
  sampleRows: Record<string, unknown>[];
}

export interface ParsedSheet {
  name: string;
  headers: string[];
  rows: Record<string, unknown>[];
  schema: SchemaSummary;
}

export interface ParsedWorkbook {
  fileName: string;
  fileSize: number;
  sheetNames: string[];
  sheets: Record<string, ParsedSheet>;
  isSample?: boolean;
}

export type ChartType = 'bar' | 'line' | 'area' | 'pie' | 'none';

export interface ChartConfig {
  type: ChartType;
  xKey: string;
  yKeys: string[];
  title: string;
}

export interface AnalysisPlan {
  title: string;
  explanation: string;
  transformCode: string;
  chartConfig: ChartConfig;
  excelEquivalent: string;
}

export interface KpiMetric {
  label: string;
  value: string | number;
}

export interface ExecutionResult {
  resultRows: Record<string, unknown>[];
  kpis: KpiMetric[];
}

export interface AnalysisFeedItem {
  id: string;
  query: string;
  sheetName: string;
  rowCountAnalyzed: number;
  createdAt: number;
  plan: AnalysisPlan;
  result: ExecutionResult;
  retried: boolean;
}

export type AnalysisStage =
  | 'idle'
  | 'parsing'
  | 'generating'
  | 'retrying'
  | 'executing';
