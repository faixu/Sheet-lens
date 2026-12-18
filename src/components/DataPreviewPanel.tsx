import { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Table2 } from 'lucide-react';
import type { ColumnSchema, ParsedSheet } from '../types/analysis';

interface DataPreviewPanelProps {
  sheet: ParsedSheet;
}

const PREVIEW_MAX_ROWS = 50;
const PAGE_SIZE = 10;

const TYPE_SHORT_LABEL: Record<ColumnSchema['type'], string> = {
  number: 'num',
  string: 'str',
  date: 'date',
  boolean: 'bool',
};

function formatPreviewCell(val: unknown, type: ColumnSchema['type']): string {
  if (val === null || val === undefined || val === '') return '';
  if (type === 'number' && typeof val === 'number') {
    return val.toLocaleString(undefined, { maximumFractionDigits: 4 });
  }
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  return String(val);
}

export function DataPreviewPanel({ sheet }: DataPreviewPanelProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [page, setPage] = useState(0);

  // Reset pagination when switching sheets
  useEffect(() => {
    setPage(0);
  }, [sheet.name]);

  const previewRows = sheet.rows.slice(0, PREVIEW_MAX_ROWS);
  const totalPreview = previewRows.length;
  const totalPages = Math.max(1, Math.ceil(totalPreview / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const startIdx = safePage * PAGE_SIZE;
  const visibleRows = previewRows.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <section
      aria-label="Worksheet Data Preview"
      className="rounded-xl border border-[#E2E8F0] bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 cursor-pointer"
        >
          <Table2 className="h-4 w-4 text-indigo-700 shrink-0" aria-hidden="true" />
          <span className="font-display text-sm font-semibold text-[#0F172A]">
            Data Preview
          </span>
          <span className="text-xs text-slate-500 tabular-nums">
            {sheet.name}
            <span className="mx-1.5 text-slate-300">·</span>
            Showing first {totalPreview} of {sheet.schema.rowCount.toLocaleString()} rows
          </span>
          {isExpanded ? (
            <ChevronUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
          )}
        </button>

        {isExpanded && totalPreview > PAGE_SIZE && (
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="tabular-nums">
              Rows {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, totalPreview)} of {totalPreview}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous preview page"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-slate-700 transition-colors hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next preview page"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-slate-700 transition-colors hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {isExpanded && (
        <div className="border-t border-[#E2E8F0]">
          {visibleRows.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-slate-500">
              This worksheet has no data rows.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                    <th
                      scope="col"
                      className="w-10 border-r border-[#E2E8F0] px-3 py-2.5 text-right font-mono text-[11px] font-medium text-slate-400"
                    >
                      #
                    </th>
                    {sheet.schema.columns.map((col) => (
                      <th
                        key={col.name}
                        scope="col"
                        className={`px-3.5 py-2.5 font-medium text-[#0F172A] whitespace-nowrap ${
                          col.type === 'number' ? 'text-right' : 'text-left'
                        }`}
                      >
                        <div className={col.type === 'number' ? 'flex flex-col items-end' : 'flex flex-col items-start'}>
                          <span className="max-w-[200px] truncate">{col.name}</span>
                          <span className="mt-0.5 font-mono text-[11px] font-normal text-slate-500">
                            {TYPE_SHORT_LABEL[col.type]}
                            {col.nullCount > 0 ? ` · ${col.nullCount} null` : ''}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {visibleRows.map((row, idx) => {
                    const rowNumber = startIdx + idx + 1;
                    return (
                      <tr key={rowNumber} className="transition-colors hover:bg-[#F8FAFC]/80">
                        <td className="border-r border-[#E2E8F0] px-3 py-2 text-right font-mono text-[11px] text-slate-400 tabular-nums">
                          {rowNumber}
                        </td>
                        {sheet.schema.columns.map((col) => {
                          const rawVal = row[col.name];
                          const isNull =
                            rawVal === null || rawVal === undefined || rawVal === '';
                          const isNegative =
                            col.type === 'number' &&
                            typeof rawVal === 'number' &&
                            rawVal < 0;

                          return (
                            <td
                              key={col.name}
                              className={`max-w-[240px] truncate px-3.5 py-2 whitespace-nowrap ${
                                col.type === 'number'
                                  ? 'text-right font-mono tabular-nums'
                                  : 'text-left text-slate-700'
                              } ${isNegative ? 'text-red-700' : ''}`}
                              title={isNull ? 'null' : String(rawVal)}
                            >
                              {isNull ? (
                                <span className="font-mono text-[11px] italic text-slate-400">
                                  null
                                </span>
                              ) : (
                                formatPreviewCell(rawVal, col.type)
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
