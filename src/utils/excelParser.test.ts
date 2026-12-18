import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coerceNumericValue,
  createSampleWorkbook,
  formatExcelSerialDate,
  generateSuggestionPrompts,
  normalizeSheetMatrix,
} from './excelParser';

test('coerceNumericValue handles currency, percentages, commas, accounting negatives, and preserves leading-zero IDs', () => {
  assert.equal(coerceNumericValue('$1,250.00'), 1250);
  assert.equal(coerceNumericValue('45%'), 45);
  assert.equal(coerceNumericValue('($450.25)'), -450.25);
  assert.equal(coerceNumericValue('1,234.5'), 1234.5);
  assert.equal(coerceNumericValue(99.5), 99.5);
  assert.equal(coerceNumericValue('02139'), null);
  assert.equal(coerceNumericValue('North America'), null);
  assert.equal(coerceNumericValue(''), null);
});

test('formatExcelSerialDate converts 1900-system serial dates to YYYY-MM-DD', () => {
  assert.equal(formatExcelSerialDate(45658), '2025-01-01');
  assert.equal(formatExcelSerialDate(44927), '2023-01-01');
  assert.equal(formatExcelSerialDate(-5), null);
});

test('normalizeSheetMatrix trims messy headers, skips empty rows, coerces types, and caps sampleRows at 5', () => {
  const matrix = [
    [null, null, null],
    ['  Order Date  ', ' Region ', ' Revenue ', ' Margin % ', ''],
    ['2025-01-05', 'North America', '$1,500.00', '32%', 'ok'],
    [null, null, null, null, null],
    ['2025-02-10', 'Europe', '$2,100.50', '-4.5%', 'flag'],
    ['2025-03-11', 'Asia-Pacific', '$950.00', '18%', null],
    ['2025-04-12', 'Europe', '$3,000.00', '22%', 'ok'],
    ['2025-05-15', 'Latin America', '$800.00', '-12%', 'flag'],
    ['2025-06-18', 'North America', '$4,200.00', '40%', 'ok'],
  ];

  const parsed = normalizeSheetMatrix(matrix, 'Q1 Sales');
  assert.deepEqual(parsed.headers, [
    'Order Date',
    'Region',
    'Revenue',
    'Margin %',
    'Column_5',
  ]);
  assert.equal(parsed.rows.length, 6);
  assert.equal(parsed.schema.rowCount, 6);
  assert.equal(parsed.schema.sampleRows.length, 5);

  const revCol = parsed.schema.columns.find((c) => c.name === 'Revenue');
  assert.equal(revCol?.type, 'number');
  assert.equal(revCol?.min, 800);
  assert.equal(revCol?.max, 4200);

  const dateCol = parsed.schema.columns.find((c) => c.name === 'Order Date');
  assert.equal(dateCol?.type, 'date');
  assert.equal(dateCol?.min, '2025-01-05');

  const extraCol = parsed.schema.columns.find((c) => c.name === 'Column_5');
  assert.equal(extraCol?.nullCount, 1);
});

test('createSampleWorkbook builds valid multi-sheet dataset and dynamic suggestions', () => {
  const wb = createSampleWorkbook();
  assert.equal(wb.sheetNames.length, 2);
  const sales = wb.sheets['Sales Ledger'];
  assert.equal(sales.schema.rowCount, 120);
  assert.equal(sales.schema.sampleRows.length, 5);

  const suggestions = generateSuggestionPrompts(sales.schema);
  assert.equal(suggestions.length, 4);
  assert.ok(suggestions.some((s) => s.includes('Region') || s.includes('Revenue')));
});
