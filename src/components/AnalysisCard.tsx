import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  Search,
} from 'lucide-react';
import type { AnalysisFeedItem } from '../types/analysis';
import {
  exportRowsToCsv,
  exportRowsToXlsx,
  formatInsightsForClipboard,
} from '../utils/exportUtils';
import { AnalysisChart } from './AnalysisChart';

interface AnalysisCardProps {
  item: AnalysisFeedItem;
}

const TABLE_PAGE_SIZE = 25;

export function AnalysisCard({ item }: AnalysisCardProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [copiedType, setCopiedType] = useState<'insights' | 'code' | 'excel' | null>(null);

  const columns = useMemo(() => {
    const keys = new Set<string>();
    for (const row of item.result.resultRows) {
      for (const k of Object.keys(row)) keys.add(k);
    }
    return Array.from(keys);
  }, [item.result.resultRows]);

  const numericColumnSet = useMemo(() => {
    const set = new Set<string>();
    for (const col of columns) {
      const nonNull = item.result.resultRows
        .map((r) => r[col])
        .filter((v) => v !== null && v !== undefined && v !== '');
      if (nonNull.length > 0 && nonNull.every((v) => typeof v === 'number')) {
        set.add(col);
      }
    }
    return set;
  }, [columns, item.result.resultRows]);

  const filteredAndSortedRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    let rows = item.result.resultRows;

    if (q) {
      rows = rows.filter((row) =>
        columns.some((col) =>
          String(row[col] ?? '')
            .toLowerCase()
            .includes(q)
        )
      );
    }

    if (sortKey) {
      rows = [...rows].sort((a, b) => {
        const av = a[sortKey];
        const bv = b[sortKey];
        if (av === bv) return 0;
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;

        if (typeof av === 'number' && typeof bv === 'number') {
          return sortDir === 'asc' ? av - bv : bv - av;
        }
        return sortDir === 'asc'
          ? String(av).localeCompare(String(bv))
          : String(bv).localeCompare(String(av));
      });
    }

    return rows;
  }, [item.result.resultRows, columns, searchTerm, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedRows.length / TABLE_PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleRows = filteredAndSortedRows.slice(
    safePage * TABLE_PAGE_SIZE,
    (safePage + 1) * TABLE_PAGE_SIZE
  );

  const handleSort = (col: string) => {
    if (sortKey === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(col);
      setSortDir(numericColumnSet.has(col) ? 'desc' : 'asc');
    }
    setPage(0);
  };

  const handleCopy = async (type: 'insights' | 'code' | 'excel', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Fallback ignored cleanly if clipboard unavailable
    }
  };

  return (
    <article
      data-testid="analysis-card"
      className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6"
    >
      {/* Card Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{item.sheetName}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="tabular-nums">
              {item.rowCountAnalyzed.toLocaleString()} source rows
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="tabular-nums">
              {item.result.resultRows.length.toLocaleString()} result rows
            </span>
          </div>
          <h3 className="mt-1 font-display text-lg font-semibold text-[#0F172A] [text-wrap:balance]">
            {item.plan.title}
          </h3>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">
            {item.plan.explanation}
          </p>
        </div>

        {/* Export Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => exportRowsToXlsx(item.result.resultRows, item.plan.title)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
            Export .xlsx
          </button>

          <button
            type="button"
            onClick={() => exportRowsToCsv(item.result.resultRows, item.plan.title)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            Export .csv
          </button>

          <button
            type="button"
            onClick={() => handleCopy('insights', formatInsightsForClipboard(item))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedType === 'insights' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                Copy Insights
              </>
            )}
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      {item.result.kpis.length > 0 && (() => {
        const visibleKpis = item.result.kpis.slice(0, 4);
        const gridColsClass =
          visibleKpis.length === 1
            ? 'grid-cols-1'
            : visibleKpis.length === 2
              ? 'grid-cols-1 sm:grid-cols-2 sm:divide-x sm:divide-y-0'
              : visibleKpis.length === 3
                ? 'grid-cols-1 sm:grid-cols-3 sm:divide-x sm:divide-y-0'
                : 'grid-cols-1 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4';
        return (
          <div
            className={`mt-5 grid divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] ${gridColsClass}`}
          >
            {visibleKpis.map((kpi, idx) => (
              <div key={`${kpi.label}-${idx}`} className="px-4 py-3">
                <div className="text-xs font-medium text-slate-500 truncate">{kpi.label}</div>
                <div className="mt-1 font-display text-xl font-bold text-[#0F172A] tabular-nums truncate">
                  {typeof kpi.value === 'number'
                    ? kpi.value.toLocaleString(undefined, { maximumFractionDigits: 2 })
                    : kpi.value}
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      {/* Interactive Recharts Visualization */}
      <div className="mt-5">
        <AnalysisChart chartConfig={item.plan.chartConfig} rows={item.result.resultRows} />
      </div>

      {/* Resulting Data Table */}
      <div className="mt-5 border-t border-[#E2E8F0] pt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h4 className="font-display text-sm font-semibold text-[#0F172A]">
            Result Table
          </h4>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(0);
              }}
              aria-label={`Search results for ${item.plan.title}`}
              placeholder="Search result rows..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {filteredAndSortedRows.length === 0 ? (
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-6 text-center text-xs text-slate-500">
            No matching rows found.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                    {columns.map((col) => {
                      const isNumeric = numericColumnSet.has(col);
                      const isSorted = sortKey === col;
                      return (
                        <th
                          key={col}
                          scope="col"
                          aria-sort={
                            isSorted
                              ? sortDir === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : 'none'
                          }
                          className={`px-3.5 py-2.5 font-medium text-[#0F172A] whitespace-nowrap ${
                            isNumeric ? 'text-right' : 'text-left'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSort(col)}
                            className={`inline-flex items-center gap-1 hover:text-indigo-700 cursor-pointer ${
                              isNumeric ? 'flex-row-reverse' : ''
                            }`}
                          >
                            <span>{col}</span>
                            {isSorted ? (
                              sortDir === 'asc' ? (
                                <ArrowUp className="h-3 w-3 text-indigo-700" aria-hidden="true" />
                              ) : (
                                <ArrowDown className="h-3 w-3 text-indigo-700" aria-hidden="true" />
                              )
                            ) : (
                              <ArrowUpDown className="h-3 w-3 text-slate-400" aria-hidden="true" />
                            )}
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {visibleRows.map((row, rowIdx) => (
                    <tr key={rowIdx} className="transition-colors hover:bg-[#F8FAFC]">
                      {columns.map((col) => {
                        const raw = row[col];
                        const isNumeric = numericColumnSet.has(col);
                        const isNegative = typeof raw === 'number' && raw < 0;
                        const isNull = raw === null || raw === undefined || raw === '';

                        return (
                          <td
                            key={col}
                            className={`px-3.5 py-2 whitespace-nowrap ${
                              isNumeric
                                ? 'text-right font-mono tabular-nums'
                                : 'text-left text-slate-700'
                            } ${isNegative ? 'bg-red-50/70 font-medium text-red-700' : ''}`}
                          >
                            {isNull ? (
                              <span className="font-mono text-[11px] italic text-slate-400">
                                null
                              </span>
                            ) : typeof raw === 'number' ? (
                              <span className="inline-flex items-center justify-end gap-1">
                                {isNegative && (
                                  <AlertTriangle
                                    className="h-3 w-3 text-red-600 shrink-0"
                                    aria-label="Negative value"
                                  />
                                )}
                                {raw.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                              </span>
                            ) : (
                              String(raw)
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500">
                <span className="tabular-nums">
                  Showing {safePage * TABLE_PAGE_SIZE + 1}–
                  {Math.min((safePage + 1) * TABLE_PAGE_SIZE, filteredAndSortedRows.length)} of{' '}
                  {filteredAndSortedRows.length} rows
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages - 1}
                    onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                    className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Collapsible Inspect Logic Drawer */}
      <div className="mt-5 border-t border-[#E2E8F0] pt-4">
        <button
          type="button"
          aria-expanded={inspectOpen}
          onClick={() => setInspectOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 transition-colors hover:text-indigo-700 cursor-pointer"
        >
          <Code2 className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
          <span>Inspect Logic</span>
          {inspectOpen ? (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          )}
        </button>

        {inspectOpen && (
          <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F172A]">
                  Executed JavaScript Transform
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('code', item.plan.transformCode)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-indigo-700 cursor-pointer"
                >
                  {copiedType === 'code' ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded border border-[#E2E8F0] bg-white p-3 font-mono text-[11px] leading-relaxed text-slate-800">
                <code>{item.plan.transformCode}</code>
              </pre>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F172A]">
                  Equivalent Excel Formula / Pivot Logic
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('excel', item.plan.excelEquivalent)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-indigo-700 cursor-pointer"
                >
                  {copiedType === 'excel' ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded border border-[#E2E8F0] bg-white p-3 font-mono text-[11px] leading-relaxed text-slate-800">
                <code>{item.plan.excelEquivalent}</code>
              </pre>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
