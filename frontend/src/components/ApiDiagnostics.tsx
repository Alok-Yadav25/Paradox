import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient, type ConnectionCheck } from '../services/apiClient';

export function ApiDiagnostics() {
  const [result, setResult] = useState<ConnectionCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    try {
      setResult(await apiClient.checkAiConnection());
    } finally {
      setChecking(false);
    }
  };
  return (
    <div className="border-t border-[var(--border-subtle)] pt-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={checking}
          onClick={() => void check()}
          className="min-h-11 px-4 py-2 border border-[var(--border-strong)] text-sm text-[var(--accent-highlight)] disabled:opacity-50"
        >
          {checking ? 'Checking connection…' : 'Verify AI Connection'}
        </button>
        <p className="text-xs text-[var(--text-secondary)]">
          Checks credentials on the server without generating dialogue. Your key stays private.
        </p>
      </div>
      <div role="status" aria-live="polite" aria-busy={checking}>
        {result && (
          <>
            <p className="text-sm text-[var(--text-primary)]">{result.message}</p>
            {result.model && (
              <p className="font-mono-code text-xs mt-1 text-[var(--text-secondary)]">
                Model: {result.model}
              </p>
            )}
          </>
        )}
      </div>
      <Link to="/help#connection" className="text-xs text-[var(--accent-highlight)] underline">
        Connection troubleshooting
      </Link>
    </div>
  );
}
