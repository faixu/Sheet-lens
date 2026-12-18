import { FileSpreadsheet, KeyRound, RotateCcw, Sparkles } from 'lucide-react';
import type { ParsedWorkbook } from '../types/analysis';

interface TopBarProps {
  workbook: ParsedWorkbook | null;
  activeSheetName: string;
  activeRowCount: number;
  activeColCount: number;
  apiSource: 'local' | 'env' | 'server' | 'none';
  onSelectSheet: (sheetName: string) => void;
  onLoadSampleData: () => void;
  onResetFile: () => void;
  onOpenApiKeyModal: () => void;
}

export function TopBar({
  workbook,
  activeSheetName,
  activeRowCount,
  activeColCount,
  apiSource,
  onSelectSheet,
  onLoadSampleData,
  onResetFile,
  onOpenApiKeyModal,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Zone 1: Brand + Active File Metadata */}
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <FileSpreadsheet className="h-5 w-5 text-indigo-700" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
              SheetLens
            </span>
          </div>

          {workbook && (
            <div className="hidden min-w-0 items-center gap-2.5 border-l border-[#E2E8F0] pl-4 text-xs text-slate-600 md:flex">
              <span className="max-w-[200px] truncate font-medium text-[#0F172A]" title={workbook.fileName}>
                {workbook.fileName}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="tabular-nums whitespace-nowrap">
                {activeRowCount.toLocaleString()} rows
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="tabular-nums whitespace-nowrap">
                {activeColCount} cols
              </span>
              {workbook.sheetNames.length > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <label htmlFor="sheet-switcher" className="sr-only">
                    Active sheet
                  </label>
                  <select
                    id="sheet-switcher"
                    aria-label="Active sheet"
                    value={activeSheetName}
                    onChange={(e) => onSelectSheet(e.target.value)}
                    className="max-w-[170px] rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 focus:border-indigo-600 focus:outline-none"
                  >
                    {workbook.sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          )}
        </div>

        {/* Zone 2: Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onLoadSampleData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 sm:px-3 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
            <span className="sm:hidden">Sample</span>
            <span className="hidden sm:inline">Load Sample Data</span>
          </button>

          {workbook && (
            <button
              type="button"
              onClick={onResetFile}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 sm:px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span className="sm:hidden">New File</span>
              <span className="hidden sm:inline">Try Another File</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenApiKeyModal}
            aria-label="API Key Settings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 sm:px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KeyRound
              className={`h-3.5 w-3.5 ${apiSource === 'none' ? 'text-amber-600' : 'text-indigo-700'}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">API Key</span>
          </button>
        </div>
      </div>

      {/* Mobile file metadata & sheet switcher row when workbook is active */}
      {workbook && (
        <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-xs text-slate-600 md:hidden">
          <div className="min-w-0 truncate">
            <span className="font-medium text-[#0F172A]">{workbook.fileName}</span>
            <span className="mx-1.5 text-slate-300">·</span>
            <span className="tabular-nums">{activeRowCount.toLocaleString()} rows</span>
          </div>
          {workbook.sheetNames.length > 0 && (
            <select
              aria-label="Active sheet mobile"
              value={activeSheetName}
              onChange={(e) => onSelectSheet(e.target.value)}
              className="max-w-[140px] rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs font-medium text-[#0F172A]"
            >
              {workbook.sheetNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
    </header>
  );
}
