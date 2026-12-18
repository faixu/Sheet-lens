import { useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import type { AnalysisStage, SchemaSummary } from '../types/analysis';
import { generateSuggestionPrompts } from '../utils/excelParser';

interface CommandBarProps {
  schema: SchemaSummary;
  stage: AnalysisStage;
  error: string | null;
  isMissingKeyError: boolean;
  onSubmitQuery: (query: string) => void;
  onOpenApiKeyModal: () => void;
}

export function CommandBar({
  schema,
  stage,
  error,
  isMissingKeyError,
  onSubmitQuery,
  onOpenApiKeyModal,
}: CommandBarProps) {
  const [query, setQuery] = useState('');

  const suggestions = useMemo(() => generateSuggestionPrompts(schema), [schema]);
  const isBusy = stage !== 'idle';

  const stageLabel =
    stage === 'parsing'
      ? 'Parsing workbook...'
      : stage === 'generating'
        ? 'Generating analysis logic...'
        : stage === 'retrying'
          ? 'Refining calculation logic after runtime check...'
          : stage === 'executing'
            ? `Running calculation on ${schema.rowCount.toLocaleString()} rows...`
            : '';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || isBusy) return;
    onSubmitQuery(trimmed);
  };

  const handleSuggestionClick = (promptText: string) => {
    if (isBusy) return;
    setQuery(promptText);
    onSubmitQuery(promptText);
  };

  return (
    <section
      aria-label="Analysis Command Bar"
      className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="analysis-query-input"
          className="font-display text-base font-semibold text-[#0F172A]"
        >
          Ask a question about {schema.sheetName}
        </label>
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
          <span>Schema-only AI · Executed locally on {schema.rowCount.toLocaleString()} rows</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-2.5 sm:flex-row">
        <input
          id="analysis-query-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={isBusy}
          placeholder="e.g. Group total revenue by region, calculate profit margin %, and highlight negative margins"
          className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 transition-colors focus:border-indigo-600 focus:bg-white focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isBusy || !query.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isBusy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Analyzing
            </>
          ) : (
            <>
              Run Analysis
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      {/* Dynamic one-click suggestion prompts */}
      <div className="mt-3.5 flex flex-wrap gap-2" role="group" aria-label="Suggested analyses">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            disabled={isBusy}
            onClick={() => handleSuggestionClick(suggestion)}
            className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-900 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 cursor-pointer"
          >
            {suggestion}
          </button>
        ))}
      </div>

      {/* Loading progress indicator */}
      {isBusy && stageLabel && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-center gap-2.5 rounded-lg border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5 text-xs font-medium text-indigo-900"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-700 shrink-0" aria-hidden="true" />
          <span>{stageLabel}</span>
        </div>
      )}

      {/* Error feedback */}
      {error && !isBusy && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
          {isMissingKeyError && (
            <button
              type="button"
              onClick={onOpenApiKeyModal}
              className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 transition-colors hover:bg-red-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Configure API Key
            </button>
          )}
        </div>
      )}
    </section>
  );
}
