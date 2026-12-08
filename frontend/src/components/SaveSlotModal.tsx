import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  HardDrive,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SaveGameFile } from '../game/core/types';
import {
  deleteSaveSlot,
  exportArchiveJson,
  importArchiveJson,
  listValidSaves,
  MAX_EXPORT_IMPORT_BYTES,
  SaveImportError,
  saveManualSlot,
  StorageQuotaError,
} from '../persistence/db';
import { useGameStore } from '../stores/useGameStore';

export interface SaveSlotModalProps {
  open: boolean;
  onClose: () => void;
  canSaveCurrent?: boolean;
  onLoadSave?: (save: SaveGameFile) => Promise<void> | void;
  embedded?: boolean;
}

const MANUAL_SLOT_COUNT = 6;

function formatPlayTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function SaveSlotModal({
  open,
  onClose,
  canSaveCurrent = false,
  onLoadSave,
  embedded = false,
}: SaveSlotModalProps) {
  const activeCase = useGameStore((s) => s.activeCase);
  const buildSaveSnapshot = useGameStore((s) => s.buildSaveSnapshot);

  const [saves, setSaves] = useState<SaveGameFile[]>([]);
  const [corruptedIds, setCorruptedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshSaves = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listValidSaves();
      setSaves(result.saves);
      setCorruptedIds(result.corruptedIds);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not read local saves.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open && !embedded) return undefined;
    let active = true;
    void listValidSaves()
      .then((result) => {
        if (!active) return;
        setSaves(result.saves);
        setCorruptedIds(result.corruptedIds);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(err instanceof Error ? err.message : 'Could not read local saves.');
      });
    return () => {
      active = false;
    };
  }, [open, embedded]);

  const handleSaveManual = async (slotIndex: number) => {
    if (!activeCase) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const snapshot = buildSaveSnapshot('manual', slotIndex);
      await saveManualSlot(slotIndex, snapshot);
      setStatusMessage(`Saved "${activeCase.title}" to Slot ${slotIndex}.`);
      await refreshSaves();
    } catch (err) {
      if (err instanceof StorageQuotaError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to write save slot.');
      }
    }
  };

  const handleDeleteSlot = async (saveId: string) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteSaveSlot(saveId);
      setStatusMessage(`Deleted save "${saveId}".`);
      await refreshSaves();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to delete save slot.');
    }
  };

  const handleExportArchive = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const json = await exportArchiveJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `paradox-saves-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setStatusMessage('Exported local archive JSON.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Archive export failed.');
    }
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setStatusMessage(null);
    try {
      if (file.size > MAX_EXPORT_IMPORT_BYTES)
        throw new SaveImportError('Import rejected: file exceeds the 2 MB maximum size limit.');
      const rawText = await file.text();
      const summary = await importArchiveJson(rawText);
      setStatusMessage(
        `Imported ${summary.importedSaves} save(s), ${summary.importedCompletions} completion(s), and ${summary.importedDailyRecords} daily record(s).`,
      );
      await refreshSaves();
    } catch (err) {
      if (err instanceof SaveImportError || err instanceof StorageQuotaError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Save import failed.');
      }
    }
  };

  const dialogRef = useDialogAccessibility(open && !embedded, onClose);

  if (!open && !embedded) {
    return null;
  }

  const autoSaves = saves.filter((s) => s.slotType === 'auto');
  const manualByIndex = new Map<number, SaveGameFile>();
  for (const save of saves) {
    if (save.slotType === 'manual') {
      manualByIndex.set(save.slotIndex, save);
    }
  }

  const body = (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono-code text-[11px] uppercase tracking-[0.2em] text-[var(--accent-primary)]">
            IndexedDB Case Vault
          </p>
          <h2 className="font-display text-lg">Save Slots & Archive Transfer</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportArchive()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--accent-primary)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--accent-primary)] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
            aria-label="Import save archive JSON file"
          />
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 px-3 py-2 text-xs border border-[var(--accent-info)] bg-[rgba(82,125,135,0.14)] text-[var(--text-primary)]"
        >
          <CheckCircle2 className="w-4 h-4 text-[var(--accent-info)] shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 px-3 py-2 text-xs border border-[var(--accent-danger)] bg-[rgba(143,48,59,0.18)] text-[var(--text-primary)]"
        >
          <AlertCircle
            className="w-4 h-4 text-[var(--accent-danger)] shrink-0"
            aria-hidden="true"
          />
          <span>{errorMessage}</span>
        </div>
      )}

      {corruptedIds.length > 0 && (
        <div
          role="alert"
          className="px-3 py-2 text-xs border border-[var(--accent-danger)] bg-[rgba(143,48,59,0.14)] text-[var(--text-secondary)]"
        >
          Quarantined {corruptedIds.length} corrupted save slot(s): {corruptedIds.join(', ')}
        </div>
      )}

      {autoSaves.length > 0 && (
        <div>
          <p className="font-mono-code text-[11px] uppercase tracking-[0.18em] text-[var(--text-secondary)] mb-2">
            Automatic Checkpoints
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {autoSaves.map((save) => (
              <div
                key={save.saveId}
                className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <HardDrive
                      className="w-3.5 h-3.5 text-[var(--accent-info)] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold truncate">{save.caseTitle}</span>
                  </div>
                  <p className="font-mono-code text-[10px] text-[var(--text-secondary)] mt-1">
                    AUTO · {save.currentPhase.toUpperCase()} ·{' '}
                    {formatPlayTime(save.playTimeSeconds)} ·{' '}
                    {new Date(save.savedAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onLoadSave && (
                    <button
                      type="button"
                      onClick={() => void onLoadSave(save)}
                      className="px-2.5 py-1 text-xs border border-[var(--border-strong)] text-[var(--accent-highlight)] hover:bg-[var(--accent-primary)] hover:text-[#0a0b0f] cursor-pointer"
                    >
                      Load
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDeleteSlot(save.saveId)}
                    aria-label={`Delete ${save.saveId}`}
                    className="p-1.5 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-danger)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="font-mono-code text-[11px] uppercase tracking-[0.18em] text-[var(--text-secondary)] mb-2">
          Manual Investigation Slots {loading ? '· Syncing…' : ''}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {Array.from({ length: MANUAL_SLOT_COUNT }, (_, idx) => idx + 1).map((slotIndex) => {
            const existing = manualByIndex.get(slotIndex);
            return (
              <div
                key={slotIndex}
                data-testid={`manual-save-slot-${slotIndex}`}
                className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-mono-code text-[11px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                    Slot 0{slotIndex}
                  </p>
                  {existing ? (
                    <>
                      <p className="text-xs font-semibold truncate mt-0.5">{existing.caseTitle}</p>
                      <p className="font-mono-code text-[10px] text-[var(--text-secondary)] mt-0.5">
                        {existing.discoveredEvidenceIds.length} clues ·{' '}
                        {formatPlayTime(existing.playTimeSeconds)} ·{' '}
                        {new Date(existing.savedAt).toLocaleString()}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)] italic mt-0.5">
                      Empty dossier slot
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canSaveCurrent && activeCase && (
                    <button
                      type="button"
                      onClick={() => void handleSaveManual(slotIndex)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[var(--border-strong)] bg-[var(--bg-panel)] text-[var(--accent-highlight)] hover:bg-[var(--accent-primary)] hover:text-[#0a0b0f] cursor-pointer"
                    >
                      <Save className="w-3 h-3" aria-hidden="true" />
                      Save
                    </button>
                  )}
                  {existing && onLoadSave && (
                    <button
                      type="button"
                      onClick={() => void onLoadSave(existing)}
                      className="px-2.5 py-1 text-xs border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-highlight)] cursor-pointer"
                    >
                      Load
                    </button>
                  )}
                  {existing && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteSlot(existing.saveId)}
                      aria-label={`Delete manual slot ${slotIndex}`}
                      className="p-1.5 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-danger)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  if (embedded) {
    return body;
  }

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Save Slots"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
    >
      <div className="noir-panel-brass max-w-3xl w-full max-h-[88vh] overflow-y-auto p-6 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close save slots dialog"
          className="absolute top-4 right-4 p-1.5 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-highlight)] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
        {body}
      </div>
    </div>
  );
}
