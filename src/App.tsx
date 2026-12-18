import { useCallback, useEffect, useState } from 'react';
import { AnalysisCard } from './components/AnalysisCard';
import { ApiKeyModal } from './components/ApiKeyModal';
import { CommandBar } from './components/CommandBar';
import { DataPreviewPanel } from './components/DataPreviewPanel';
import { EmptyDropzone } from './components/EmptyDropzone';
import { TopBar } from './components/TopBar';
import {
  getApiKeyStatus,
  getStoredLocalApiKey,
  MissingApiKeyError,
  runSchemaOnlyAnalysis,
  setStoredLocalApiKey,
  type ApiKeyStatus,
} from './services/aiAnalyzer';
import type {
  AnalysisFeedItem,
  AnalysisStage,
  ParsedWorkbook,
} from './types/analysis';
import {
  createSampleWorkbook,
  parseSpreadsheetFile,
} from './utils/excelParser';

export default function App() {
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [activeSheetName, setActiveSheetName] = useState<string>('');
  const [stage, setStage] = useState<AnalysisStage>('idle');
  const [parseError, setParseError] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [isMissingKeyError, setIsMissingKeyError] = useState(false);
  const [feed, setFeed] = useState<AnalysisFeedItem[]>([]);

  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [localApiKey, setLocalApiKey] = useState(() => getStoredLocalApiKey());
  const [apiStatus, setApiStatus] = useState<ApiKeyStatus>({
    source: 'none',
    hasLocalKey: false,
    hasEnvKey: false,
    hasServerKey: false,
  });

  const refreshApiStatus = useCallback(async () => {
    const next = await getApiKeyStatus();
    setApiStatus(next);
  }, []);

  useEffect(() => {
    refreshApiStatus();
  }, [refreshApiStatus]);

  const activeSheet = workbook ? workbook.sheets[activeSheetName] ?? null : null;

  const handleFileSelected = async (file: File) => {
    setParseError(null);
    setAnalysisError(null);
    setIsMissingKeyError(false);
    setStage('parsing');
    try {
      const parsed = await parseSpreadsheetFile(file);
      setWorkbook(parsed);
      setActiveSheetName(parsed.sheetNames[0]);
      setFeed([]);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse file.');
    } finally {
      setStage('idle');
    }
  };

  const handleLoadSampleData = () => {
    setParseError(null);
    setAnalysisError(null);
    setIsMissingKeyError(false);
    const sample = createSampleWorkbook();
    setWorkbook(sample);
    setActiveSheetName(sample.sheetNames[0]);
    setFeed([]);
  };

  const handleResetFile = () => {
    setWorkbook(null);
    setActiveSheetName('');
    setFeed([]);
    setParseError(null);
    setAnalysisError(null);
    setIsMissingKeyError(false);
    setStage('idle');
  };

  const handleSelectSheet = (sheetName: string) => {
    setActiveSheetName(sheetName);
    setAnalysisError(null);
    setIsMissingKeyError(false);
  };

  const handleSaveApiKey = async (key: string) => {
    setStoredLocalApiKey(key);
    setLocalApiKey(key.trim());
    setIsMissingKeyError(false);
    setAnalysisError(null);
    await refreshApiStatus();
  };

  const handleRunAnalysis = async (query: string) => {
    if (!activeSheet) return;
    setAnalysisError(null);
    setIsMissingKeyError(false);

    try {
      const outcome = await runSchemaOnlyAnalysis(
        activeSheet.schema,
        activeSheet.rows,
        query,
        setStage
      );

      const newItem: AnalysisFeedItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        query,
        sheetName: activeSheet.name,
        rowCountAnalyzed: activeSheet.rows.length,
        createdAt: Date.now(),
        plan: outcome.plan,
        result: outcome.result,
        retried: outcome.retried,
      };

      setFeed((prev) => [newItem, ...prev]);
    } catch (err) {
      if (err instanceof MissingApiKeyError) {
        setIsMissingKeyError(true);
        setAnalysisError(err.message);
        setApiModalOpen(true);
      } else {
        setAnalysisError(
          err instanceof Error
            ? err.message
            : 'Analysis failed. Please try rephrasing your request.'
        );
      }
    } finally {
      setStage('idle');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <TopBar
        workbook={workbook}
        activeSheetName={activeSheetName}
        activeRowCount={activeSheet?.schema.rowCount ?? 0}
        activeColCount={activeSheet?.schema.columnCount ?? 0}
        apiSource={apiStatus.source}
        onSelectSheet={handleSelectSheet}
        onLoadSampleData={handleLoadSampleData}
        onResetFile={handleResetFile}
        onOpenApiKeyModal={() => setApiModalOpen(true)}
      />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {!workbook || !activeSheet ? (
          <EmptyDropzone
            isParsing={stage === 'parsing'}
            parseError={parseError}
            onFileSelected={handleFileSelected}
            onLoadSampleData={handleLoadSampleData}
          />
        ) : (
          <div className="space-y-6">
            <DataPreviewPanel sheet={activeSheet} />

            <CommandBar
              schema={activeSheet.schema}
              stage={stage}
              error={analysisError}
              isMissingKeyError={isMissingKeyError}
              onSubmitQuery={handleRunAnalysis}
              onOpenApiKeyModal={() => setApiModalOpen(true)}
            />

            {feed.length > 0 ? (
              <section aria-label="Analysis Results" className="space-y-6">
                {feed.map((item) => (
                  <AnalysisCard key={item.id} item={item} />
                ))}
              </section>
            ) : (
              <section className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-10 text-center">
                <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                  Ready to analyze {activeSheet.name}
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                  Enter a question above or click one of the suggested analyses to compute verified metrics, interactive charts, and exportable tables in your browser.
                </p>
              </section>
            )}
          </div>
        )}
      </main>

      <ApiKeyModal
        isOpen={apiModalOpen}
        status={apiStatus}
        initialLocalKey={localApiKey}
        onSaveKey={handleSaveApiKey}
        onClose={() => setApiModalOpen(false)}
      />
    </div>
  );
}
