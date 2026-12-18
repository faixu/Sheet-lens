import * as XLSX from 'xlsx';
import type {
  ColumnSchema,
  ColumnType,
  ParsedSheet,
  ParsedWorkbook,
  SchemaSummary,
} from '../types/analysis';

export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const SUPPORTED_EXTENSIONS = ['.xlsx', '.xls', '.csv'];

export function isSupportedSpreadsheetFile(fileName: string): boolean {
  const lower = fileName.toLowerCase().trim();
  return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/**
 * Converts an Excel 1900-system serial date number into YYYY-MM-DD.
 */
export function formatExcelSerialDate(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) {
    return null;
  }
  // Excel treats 1900 as a leap year; serials >= 60 are offset by 1 day from 1899-12-30.
  const utcDays = serial >= 60 ? Math.floor(serial) - 25569 : Math.floor(serial) - 25568;
  const date = new Date(utcDays * 86400 * 1000);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatJsDateToIso(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Attempts to normalize common date strings into YYYY-MM-DD.
 */
export function normalizeDateString(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Strict ISO YYYY-MM-DD or YYYY-MM-DDTHH:mm...
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Slash or dash dates like MM/DD/YYYY or YYYY/MM/DD
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const m = Number(slashMatch[1]);
    const d = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

/**
 * Coerces formatted numeric strings such as "$1,250.00", "(450.25)", or "45%".
 * Preserves leading-zero identifiers (e.g. "02139") as non-numeric.
 */
export function coerceNumericValue(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val !== 'string') {
    return null;
  }

  let s = val.trim();
  if (!s) return null;

  // Preserve zip codes / zero-padded IDs like "00123"
  if (/^0\d+$/.test(s)) {
    return null;
  }

  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }

  // Strip common currency symbols, commas, spaces, and trailing percent signs
  s = s.replace(/^[$€£¥₹]\s*/, '').replace(/\s*%$/, '').replace(/,/g, '').trim();
  if (!s) return null;

  // Only accept strict numeric syntax
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)) {
    return null;
  }

  const parsed = Number(s);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return negative ? -Math.abs(parsed) : parsed;
}

function isEmptyCell(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'string' && val.trim() === '') return true;
  return false;
}

function normalizeHeaderNames(rawHeaders: unknown[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((cell, idx) => {
    const baseRaw = isEmptyCell(cell) ? `Column_${idx + 1}` : String(cell).trim().replace(/\s+/g, ' ');
    const count = seen.get(baseRaw) ?? 0;
    seen.set(baseRaw, count + 1);
    return count === 0 ? baseRaw : `${baseRaw} (${count + 1})`;
  });
}

function inferColumnTypeAndNormalize(
  rows: Record<string, unknown>[],
  header: string
): { type: ColumnType; values: unknown[] } {
  const rawValues = rows.map((r) => r[header]);
  const nonNull = rawValues.filter((v) => !isEmptyCell(v));

  if (nonNull.length === 0) {
    return { type: 'string', values: rawValues.map(() => null) };
  }

  // Check boolean
  const boolCount = nonNull.filter((v) => {
    if (typeof v === 'boolean') return true;
    if (typeof v === 'string') {
      const low = v.trim().toLowerCase();
      return low === 'true' || low === 'false';
    }
    return false;
  }).length;
  if (boolCount === nonNull.length) {
    return {
      type: 'boolean',
      values: rawValues.map((v) => {
        if (isEmptyCell(v)) return null;
        if (typeof v === 'boolean') return v;
        return String(v).trim().toLowerCase() === 'true';
      }),
    };
  }

  // Check date (JS Date objects or YYYY-MM-DD / MM/DD/YYYY strings)
  const dateCandidates = nonNull.map((v) => {
    if (v instanceof Date && !Number.isNaN(v.getTime())) {
      return formatJsDateToIso(v);
    }
    if (typeof v === 'string') {
      return normalizeDateString(v);
    }
    return null;
  });
  const validDates = dateCandidates.filter((d) => d !== null).length;
  if (validDates / nonNull.length >= 0.8) {
    let idx = 0;
    const normalized = rawValues.map((v) => {
      if (isEmptyCell(v)) return null;
      const d = dateCandidates[idx++];
      return d ?? String(v).trim();
    });
    return { type: 'date', values: normalized };
  }

  // Check numeric (numbers or formatted numeric strings like "$1,250.00" / "45%")
  const numericCandidates = nonNull.map((v) => coerceNumericValue(v));
  const validNumbers = numericCandidates.filter((n) => n !== null).length;
  if (validNumbers / nonNull.length >= 0.8) {
    let idx = 0;
    const normalized = rawValues.map((v) => {
      if (isEmptyCell(v)) return null;
      const n = numericCandidates[idx++];
      return n !== null ? n : String(v).trim();
    });
    return { type: 'number', values: normalized };
  }

  // Default: trimmed string
  return {
    type: 'string',
    values: rawValues.map((v) => {
      if (isEmptyCell(v)) return null;
      if (v instanceof Date && !Number.isNaN(v.getTime())) {
        return formatJsDateToIso(v);
      }
      return String(v).trim();
    }),
  };
}

function computeColumnStats(
  name: string,
  type: ColumnType,
  values: unknown[]
): ColumnSchema {
  let nullCount = 0;
  const unique = new Set<string>();
  let min: string | number | null = null;
  let max: string | number | null = null;

  for (const val of values) {
    if (val === null || val === undefined || val === '') {
      nullCount++;
      continue;
    }
    unique.add(String(val));

    if (type === 'number' && typeof val === 'number') {
      if (min === null || val < (min as number)) min = val;
      if (max === null || val > (max as number)) max = val;
    } else if (type === 'date' && typeof val === 'string') {
      if (min === null || val < (min as string)) min = val;
      if (max === null || val > (max as string)) max = val;
    } else if (type === 'string') {
      const s = String(val);
      if (min === null || s < (min as string)) min = s;
      if (max === null || s > (max as string)) max = s;
    }
  }

  return {
    name,
    type,
    min,
    max,
    uniqueCount: unique.size,
    nullCount,
  };
}

/**
 * Normalizes a 2D array of spreadsheet cells into a structured ParsedSheet
 * with trimmed/deduplicated headers, empty-row filtering, coerced types, and
 * schema-only summary (max 5 sample rows).
 */
export function normalizeSheetMatrix(
  matrix: unknown[][],
  sheetName: string
): ParsedSheet {
  // Find first non-empty row to treat as header
  let headerRowIndex = 0;
  while (
    headerRowIndex < matrix.length &&
    matrix[headerRowIndex].every((cell) => isEmptyCell(cell))
  ) {
    headerRowIndex++;
  }

  if (headerRowIndex >= matrix.length) {
    return {
      name: sheetName,
      headers: [],
      rows: [],
      schema: {
        sheetName,
        rowCount: 0,
        columnCount: 0,
        columns: [],
        sampleRows: [],
      },
    };
  }

  const rawHeaderRow = matrix[headerRowIndex];
  // Determine max column width across header and data rows
  let maxCols = rawHeaderRow.length;
  for (let i = headerRowIndex + 1; i < matrix.length; i++) {
    if (matrix[i].length > maxCols) {
      maxCols = matrix[i].length;
    }
  }

  // Trim trailing completely empty columns
  while (maxCols > 0) {
    const colIdx = maxCols - 1;
    const anyValue = matrix
      .slice(headerRowIndex)
      .some((row) => !isEmptyCell(row[colIdx]));
    if (anyValue) break;
    maxCols--;
  }

  const paddedHeaderRow = Array.from({ length: maxCols }, (_, i) => rawHeaderRow[i] ?? null);
  const headers = normalizeHeaderNames(paddedHeaderRow);

  const rawRowObjects: Record<string, unknown>[] = [];
  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const rowArr = matrix[r];
    if (!rowArr || rowArr.every((cell) => isEmptyCell(cell))) {
      continue; // Skip empty rows
    }
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = rowArr[c] ?? null;
    }
    rawRowObjects.push(obj);
  }

  const columns: ColumnSchema[] = [];
  const columnValuesMap = new Map<string, unknown[]>();

  for (const header of headers) {
    const { type, values } = inferColumnTypeAndNormalize(rawRowObjects, header);
    columnValuesMap.set(header, values);
    columns.push(computeColumnStats(header, type, values));
  }

  const normalizedRows: Record<string, unknown>[] = rawRowObjects.map((_, rowIdx) => {
    const rowObj: Record<string, unknown> = {};
    for (const header of headers) {
      const colVals = columnValuesMap.get(header)!;
      rowObj[header] = colVals[rowIdx] ?? null;
    }
    return rowObj;
  });

  const schema: SchemaSummary = {
    sheetName,
    rowCount: normalizedRows.length,
    columnCount: headers.length,
    columns,
    sampleRows: normalizedRows.slice(0, 5),
  };

  return {
    name: sheetName,
    headers,
    rows: normalizedRows,
    schema,
  };
}

/**
 * Parses an uploaded .xlsx, .xls, or .csv File entirely in the browser.
 */
export async function parseSpreadsheetFile(file: File): Promise<ParsedWorkbook> {
  if (!isSupportedSpreadsheetFile(file.name)) {
    throw new Error('Unsupported file format. Please upload a .xlsx, .xls, or .csv file.');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('File exceeds the 20 MB size limit. Please upload a smaller file.');
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    cellNF: true,
    raw: true,
  });

  if (!workbook.SheetNames.length) {
    throw new Error('No worksheets found in this file.');
  }

  const sheets: Record<string, ParsedSheet> = {};
  const nonEmptySheetNames: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;

    // Pre-convert any numeric cells formatted as Excel dates if cellDates missed custom date NFs
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      raw: true,
      defval: null,
      blankrows: false,
    });

    const parsed = normalizeSheetMatrix(matrix, sheetName);
    sheets[sheetName] = parsed;
    nonEmptySheetNames.push(sheetName);
  }

  if (nonEmptySheetNames.length === 0) {
    throw new Error('The uploaded workbook does not contain any readable sheets.');
  }

  return {
    fileName: file.name,
    fileSize: file.size,
    sheetNames: nonEmptySheetNames,
    sheets,
    isSample: false,
  };
}

/**
 * Dynamically generates 4 concise natural-language suggestion prompts
 * tailored to the active sheet's actual column names and inferred types.
 */
export function generateSuggestionPrompts(schema: SchemaSummary): string[] {
  const numCols = schema.columns.filter((c) => c.type === 'number');
  const strCols = schema.columns.filter((c) => c.type === 'string');
  const dateCols = schema.columns.filter((c) => c.type === 'date');

  const primaryNum = numCols[0]?.name;
  const secondaryNum = numCols[1]?.name;
  const primaryDim = strCols[0]?.name;
  const secondaryDim = strCols[1]?.name;
  const dateCol = dateCols[0]?.name;

  const suggestions: string[] = [];

  if (primaryDim && primaryNum && secondaryNum) {
    suggestions.push(
      `Group total ${primaryNum} and ${secondaryNum} by ${primaryDim}, sorted highest to lowest`
    );
  } else if (primaryDim && primaryNum) {
    suggestions.push(
      `Summarize total and average ${primaryNum} by ${primaryDim}`
    );
  }

  // Domain-aware profit/margin suggestion when cost & revenue-like columns exist
  const revCol = numCols.find((c) => /rev|sales|amount|total/i.test(c.name));
  const costCol = numCols.find((c) => /cost|cogs|expense/i.test(c.name));
  if (revCol && costCol && primaryDim) {
    suggestions.push(
      `Group ${revCol.name} by ${primaryDim}, calculate profit margin %, and flag negative margins`
    );
  } else if (secondaryDim && primaryNum) {
    suggestions.push(
      `Find top 10 ${secondaryDim} performers ranked by ${primaryNum}`
    );
  }

  if (dateCol && primaryNum) {
    suggestions.push(
      `Show monthly trend of ${primaryNum} over ${dateCol}`
    );
  } else if (primaryNum) {
    suggestions.push(
      `Identify outliers and distribution quartiles for ${primaryNum}`
    );
  }

  if (primaryDim && secondaryDim && numCols.length > 0) {
    suggestions.push(
      `Cross-tabulate ${primaryDim} vs ${secondaryDim} by total ${primaryNum}`
    );
  }

  // Deduplicate and guarantee exactly 4 clean prompts
  const fallbacks = [
    'Summarize key totals, averages, and missing values across all columns',
    'Show the top 10 rows ranked by the largest numeric metric',
    'Break down row counts and share % by the main category',
    'Highlight anomalies, negative values, or rows with null fields',
  ];

  const unique = Array.from(new Set(suggestions));
  for (const fb of fallbacks) {
    if (unique.length >= 4) break;
    if (!unique.includes(fb)) unique.push(fb);
  }

  return unique.slice(0, 4);
}

/**
 * Generates a realistic multi-sheet sample workbook for instant exploration.
 */
export function createSampleWorkbook(): ParsedWorkbook {
  const regions = ['North America', 'Europe', 'Asia-Pacific', 'Latin America'];
  const categories = ['Enterprise Cloud', 'Analytics Suite', 'Hardware Gateway', 'Managed Support'];
  const reps = ['Maya Lin', 'David Park', 'Elena Rostova', 'Lucas Weber', 'Priya Nair', 'Samir Patel'];

  const salesHeaders = [
    'Order Date',
    'Region',
    'Category',
    'Sales Rep',
    'Units',
    'Unit Price',
    'Revenue',
    'Cost',
    'Discount %',
  ];

  const salesMatrix: unknown[][] = [salesHeaders];

  // Deterministic pseudo-random helper so sample data is stable across loads
  let seed = 42;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 120; i++) {
    const month = (i % 12) + 1;
    const day = ((i * 7) % 28) + 1;
    const dateStr = `2025-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const region = regions[i % regions.length];
    const category = categories[(i + Math.floor(i / 4)) % categories.length];
    const rep = reps[(i + Math.floor(i / 3)) % reps.length];
    const units = Math.floor(nextRand() * 35) + 4;
    const basePrice =
      category === 'Enterprise Cloud'
        ? 480
        : category === 'Analytics Suite'
          ? 320
          : category === 'Hardware Gateway'
            ? 210
            : 150;
    const unitPrice = Math.round(basePrice * (0.9 + nextRand() * 0.25));
    const discountPct = region === 'Latin America' && i % 5 === 0 ? 28 : Math.round(nextRand() * 14);
    const revenue = Math.round(units * unitPrice * (1 - discountPct / 100));

    // Introduce realistic negative-margin deals in Latin America / Hardware Gateway
    const costRatio =
      region === 'Latin America' && category === 'Hardware Gateway'
        ? 1.12
        : category === 'Hardware Gateway'
          ? 0.78
          : 0.56 + nextRand() * 0.14;
    const cost = Math.round(units * unitPrice * costRatio);

    salesMatrix.push([
      dateStr,
      region,
      category,
      i % 29 === 0 ? null : rep, // realistic sparse null value
      units,
      `$${unitPrice.toLocaleString('en-US')}.00`, // test formatted currency coercion
      revenue,
      cost,
      `${discountPct}%`, // test percentage coercion
    ]);
  }

  const inventoryHeaders = [
    'SKU',
    'Product Name',
    'Warehouse',
    'Category',
    'Stock On Hand',
    'Reorder Point',
    'Unit Cost',
    'Lead Time Days',
    'Active',
  ];

  const warehouses = ['US-East Newark', 'EU-Central Frankfurt', 'APAC Singapore'];
  const products = [
    ['GW-100', 'Edge Gateway Standard', 'Hardware Gateway', 142, 80, 145, 14],
    ['GW-200', 'Edge Gateway Pro PoE', 'Hardware Gateway', 34, 60, 210, 21],
    ['CLD-01', 'Enterprise Cloud Seat Pack', 'Enterprise Cloud', 500, 100, 190, 2],
    ['ANL-10', 'Analytics Core License', 'Analytics Suite', 280, 75, 120, 1],
    ['SUP-24', '24x7 Priority SLA Pack', 'Managed Support', 95, 40, 85, 3],
    ['GW-300', 'Industrial DIN Sensor Hub', 'Hardware Gateway', 18, 45, 165, 28],
    ['ANL-20', 'Forecasting Add-On Seat', 'Analytics Suite', 164, 50, 95, 2],
    ['GW-400', 'Rackmount Concentrator', 'Hardware Gateway', 62, 50, 340, 19],
  ] as const;

  const inventoryMatrix: unknown[][] = [inventoryHeaders];
  for (let i = 0; i < 24; i++) {
    const p = products[i % products.length];
    const wh = warehouses[i % warehouses.length];
    const stock = Math.max(5, Math.round(p[3] * (0.4 + ((i * 3) % 10) * 0.12)));
    inventoryMatrix.push([
      `${p[0]}-${String(i + 1).padStart(2, '0')}`,
      p[1],
      wh,
      p[2],
      stock,
      p[4],
      p[5],
      p[6],
      i % 11 !== 0,
    ]);
  }

  const salesSheet = normalizeSheetMatrix(salesMatrix, 'Sales Ledger');
  const inventorySheet = normalizeSheetMatrix(inventoryMatrix, 'Inventory Summary');

  return {
    fileName: 'Q1_Global_Sales_And_Inventory.xlsx',
    fileSize: 48240,
    sheetNames: ['Sales Ledger', 'Inventory Summary'],
    sheets: {
      'Sales Ledger': salesSheet,
      'Inventory Summary': inventorySheet,
    },
    isSample: true,
  };
}
