import { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Trash2, X } from 'lucide-react';
import type { ApiKeyStatus } from '../services/aiAnalyzer';

interface ApiKeyModalProps {
  isOpen: boolean;
  status: ApiKeyStatus;
  initialLocalKey: string;
  onSaveKey: (key: string) => void;
  onClose: () => void;
}

export function ApiKeyModal({
  isOpen,
  status,
  initialLocalKey,
  onSaveKey,
  onClose,
}: ApiKeyModalProps) {
  const [draftKey, setDraftKey] = useState(initialLocalKey);

  useEffect(() => {
    if (isOpen) {
      setDraftKey(initialLocalKey);
    }
  }, [isOpen, initialLocalKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const statusLabel =
    status.source === 'local'
      ? 'Using key saved in browser storage'
      : status.source === 'env'
        ? 'Using build environment key (VITE_GEMINI_API_KEY)'
        : status.source === 'server'
          ? 'Connected via server environment key'
          : 'No API key configured yet';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-indigo-700" aria-hidden="true" />
            <h2
              id="api-key-modal-title"
              className="font-display text-lg font-semibold text-[#0F172A]"
            >
              Gemini API Key Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API Key Settings"
            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          When running without a configured server or build key, enter a Google Gemini API key to store locally in your browser. Only worksheet headers and 5 sample rows are ever sent.
        </p>

        <div className="mt-4 flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-slate-700">
          <CheckCircle2
            className={`h-4 w-4 shrink-0 ${
              status.source === 'none' ? 'text-amber-600' : 'text-emerald-700'
            }`}
            aria-hidden="true"
          />
          <span>{statusLabel}</span>
        </div>

        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            onSaveKey(draftKey);
            onClose();
          }}
        >
          <div>
            <label
              htmlFor="gemini-api-key-input"
              className="block text-xs font-medium text-[#0F172A]"
            >
              Browser API Key (localStorage override)
            </label>
            <input
              id="gemini-api-key-input"
              type="password"
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="AIza..."
              autoComplete="off"
              className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            {initialLocalKey ? (
              <button
                type="button"
                onClick={() => {
                  setDraftKey('');
                  onSaveKey('');
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear Saved Key
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-[#F8FAFC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-800 cursor-pointer"
              >
                Save Key
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
