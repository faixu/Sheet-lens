import * as XLSX from 'xlsx';
import type { AnalysisFeedItem } from '../types/analysis';

function sanitizeFileStem(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'analysis_result'
  );
}

export function exportRowsToXlsx(
  rows: Record<string, unknown>[],
  title: string
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Result: 'No rows' }]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Analysis');
  XLSX.writeFile(workbook, `${sanitizeFileStem(title)}.xlsx`);
}

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const headers = Array.from(
    rows.reduce((set, row) => {
      for (const key of Object.keys(row)) set.add(key);
      return set;
    }, new Set<string>())
  );
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(',')),
  ];
  return lines.join('\r\n');
}

export function exportRowsToCsv(
  rows: Record<string, unknown>[],
  title: string
): void {
  const csv = buildCsvContent(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeFileStem(title)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function formatInsightsForClipboard(item: AnalysisFeedItem): string {
  const lines: string[] = [
    item.plan.title,
    item.plan.explanation,
    '',
  ];

  if (item.result.kpis.length > 0) {
    lines.push('Key Metrics:');
    for (const kpi of item.result.kpis) {
      lines.push(`- ${kpi.label}: ${kpi.value}`);
    }
    lines.push('');
  }

  lines.push(`Rows returned: ${item.result.resultRows.length} (from ${item.rowCountAnalyzed} source rows in "${item.sheetName}")`);
  if (item.plan.excelEquivalent) {
    lines.push(`Excel Equivalent: ${item.plan.excelEquivalent}`);
  }
  return lines.join('\n');
}

/**
 * Exports a Recharts SVG element inside `containerEl` to a crisp 2x PNG download.
 */
export async function downloadChartAsPng(
  containerEl: HTMLElement | null,
  title: string
): Promise<boolean> {
  if (!containerEl) return false;
  const svgEl = containerEl.querySelector('svg.recharts-surface') ?? containerEl.querySelector('svg');
  if (!svgEl) return false;

  const rect = svgEl.getBoundingClientRect();
  const width = Math.max(Math.round(rect.width), 640);
  const height = Math.max(Math.round(rect.height), 320);

  const cloned = svgEl.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('width', String(width));
  cloned.setAttribute('height', String(height));

  // Ensure crisp readable typography on standalone SVG export
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = `text { font-family: "Public Sans", system-ui, sans-serif; }`;
  cloned.insertBefore(styleEl, cloned.firstChild);

  const svgData = new XMLSerializer().serializeToString(cloned);
  const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to rasterize chart SVG.'));
      image.src = svgUrl;
    });

    const scale = 2;
    const headerPad = 48;
    const pad = 24;
    const canvas = document.createElement('canvas');
    canvas.width = (width + pad * 2) * scale;
    canvas.height = (height + headerPad + pad) * scale;

    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    ctx.scale(scale, scale);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width + pad * 2, height + headerPad + pad);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(title, pad, 30);

    ctx.drawImage(img, pad, headerPad, width, height);

    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `${sanitizeFileStem(title)}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
