import { useRef, useState, type DragEvent } from 'react';
import { AlertCircle, FileSpreadsheet, Loader2, ShieldCheck, Upload } from 'lucide-react';

interface EmptyDropzoneProps {
  isParsing: boolean;
  parseError: string | null;
  onFileSelected: (file: File) => void;
  onLoadSampleData: () => void;
}

export function EmptyDropzone({
  isParsing,
  parseError,
  onFileSelected,
  onLoadSampleData,
}: EmptyDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  return (
    <section className="mx-auto max-w-3xl py-10 sm:py-16">
      <div className="mb-8 text-center">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl [text-wrap:balance]">
          Analyze spreadsheets locally with deterministic precision
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-slate-600">
          Drop an Excel workbook or CSV file to inspect columns, ask natural-language questions, and export verified tables and charts.
        </p>
      </div>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border bg-white p-8 text-center transition-colors sm:p-12 ${
          isDragging
            ? 'border-indigo-600 bg-indigo-50/40'
            : 'border-[#E2E8F0]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          aria-label="Upload spreadsheet file"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFileSelected(file);
            e.target.value = '';
          }}
        />

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
          {isParsing ? (
            <Loader2 className="h-6 w-6 animate-spin text-indigo-700" aria-hidden="true" />
          ) : (
            <Upload className="h-6 w-6 text-indigo-700" aria-hidden="true" />
          )}
        </div>

        <h2 className="mt-5 font-display text-lg font-semibold text-[#0F172A]">
          {isParsing ? 'Parsing workbook...' : 'Drop your .xlsx, .xls, or .csv file here'}
        </h2>
        <p className="mt-1.5 text-sm text-slate-500">
          Maximum file size 20 MB · Multi-sheet workbooks supported
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={isParsing}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-800 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Choose File
          </button>

          <button
            type="button"
            disabled={isParsing}
            onClick={onLoadSampleData}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 cursor-pointer whitespace-nowrap shrink-0"
          >
            Load Sample Data
          </button>
        </div>

        {parseError && (
          <div
            role="alert"
            className="mx-auto mt-6 flex max-w-lg items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-left text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{parseError}</span>
          </div>
        )}

        <div className="mt-8 flex items-center justify-center gap-2 border-t border-[#E2E8F0] pt-6 text-xs text-slate-600">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>
            Your spreadsheet stays in your browser — only column headers &amp; 5 sample rows are sent to AI.
          </span>
        </div>
      </div>
    </section>
  );
}
