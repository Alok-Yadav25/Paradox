import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCode2,
  Play,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { GameTopNav } from '../components/GameTopNav';
import { CaseSchema } from '../game/core/schemas';
import type {
  CaseValidationResult,
  Character,
  DifficultyLevel,
  Evidence,
  EvidenceCategory,
  ForensicPuzzleType,
  GroundTruth,
  Location,
  ThemePreset,
} from '../game/core/types';
import { CHAPTER_1_MIDNIGHT_CALLER } from '../game/generation/campaignPacks';
import { solveCaseAutomated, validateCase } from '../game/validation';
import { getUtf8ByteLength, MAX_EXPORT_IMPORT_BYTES } from '../persistence/db';
import { apiClient } from '../services/apiClient';
import { useGameStore } from '../stores/useGameStore';
import { useProfileStore } from '../stores/useProfileStore';

function createSandboxStarter(): GroundTruth {
  const cloned = JSON.parse(JSON.stringify(CHAPTER_1_MIDNIGHT_CALLER)) as GroundTruth;
  return {
    ...cloned,
    caseId: 'custom_midnight_study',
    seed: 'custom-sandbox-01',
    mode: 'custom',
    title: 'Custom Case — Midnight Alibi',
    subtitle: 'User-authored sandbox investigation ready for validation.',
  };
}

export function SandboxCreatorPage() {
  const navigate = useNavigate();
  const startCase = useGameStore((s) => s.startCase);
  const addCustomCasePack = useProfileStore((s) => s.addCustomCasePack);

  const [caseDraft, setCaseDraft] = useState<GroundTruth>(() => createSandboxStarter());
  const [editorMode, setEditorMode] = useState<'form' | 'json'>('form');
  const [rawJson, setRawJson] = useState<string>(() =>
    JSON.stringify(createSandboxStarter(), null, 2),
  );
  const [validationResult, setValidationResult] = useState<CaseValidationResult | null>(null);
  const [validatedSnapshot, setValidatedSnapshot] = useState<string | null>(null);
  const [serverValidationNote, setServerValidationNote] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentSerialized = useMemo(() => JSON.stringify(caseDraft), [caseDraft]);
  const isCurrentlyValidated =
    Boolean(validationResult?.valid) && validatedSnapshot === currentSerialized;

  const syncDraft = (next: GroundTruth) => {
    setCaseDraft(next);
    setRawJson(JSON.stringify(next, null, 2));
    setStatusMessage(null);
  };

  const handleRunValidator = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setServerValidationNote(null);

    let candidate: unknown = caseDraft;
    if (editorMode === 'json') {
      if (getUtf8ByteLength(rawJson) > MAX_EXPORT_IMPORT_BYTES) {
        setErrorMessage('JSON exceeds the 2 MB maximum case file size.');
        return;
      }
      try {
        candidate = JSON.parse(rawJson);
      } catch {
        setErrorMessage('JSON syntax error: fix malformed JSON before validating.');
        return;
      }
    }

    const result = validateCase(candidate);
    const parsed = CaseSchema.safeParse(candidate);
    if (parsed.success) {
      const normalized = parsed.data as GroundTruth;
      setCaseDraft(normalized);
      setRawJson(JSON.stringify(normalized, null, 2));
      const solver = solveCaseAutomated(normalized);
      if (result.valid && solver.solvable) {
        setValidatedSnapshot(JSON.stringify(normalized));
        setStatusMessage(
          `Validation & Automated Solver passed (${solver.trace.length} logical steps, culprit uniquely proven).`,
        );
      } else {
        setValidatedSnapshot(null);
      }
    } else {
      setValidatedSnapshot(null);
    }

    setValidationResult(result);

    const serverCheck = await apiClient.validateCase(
      (parsed.success ? parsed.data : caseDraft) as GroundTruth,
    );
    if (serverCheck) {
      setServerValidationNote(
        serverCheck.valid
          ? 'FastAPI server validator confirmed case integrity.'
          : `FastAPI server flagged ${serverCheck.errors.length} error(s).`,
      );
    }
  };

  const handleJsonApply = (text: string) => {
    setRawJson(text);
    setErrorMessage(null);
    try {
      const parsed = JSON.parse(text);
      const checked = CaseSchema.safeParse(parsed);
      if (checked.success) {
        setCaseDraft(checked.data as GroundTruth);
      }
    } catch {
      // Allow user to keep typing until valid JSON
    }
  };

  const handleImportJson = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setStatusMessage(null);
    if (file.size > MAX_EXPORT_IMPORT_BYTES) {
      setErrorMessage('Import rejected: file exceeds 2 MB size limit.');
      return;
    }

    try {
      const content = await file.text();
      if (getUtf8ByteLength(content) > MAX_EXPORT_IMPORT_BYTES) {
        setErrorMessage('Import rejected: UTF-8 payload exceeds 2 MB limit.');
        return;
      }
      const raw = JSON.parse(content);
      const parsed = CaseSchema.safeParse(raw);
      if (!parsed.success) {
        setErrorMessage(
          `Schema validation rejected file: ${parsed.error.issues[0]?.path.join('.') ?? 'root'} — ${parsed.error.issues[0]?.message ?? 'invalid format'}`,
        );
        return;
      }
      const next = { ...(parsed.data as GroundTruth), mode: 'custom' as const };
      syncDraft(next);
      setValidatedSnapshot(null);
      setValidationResult(null);
      setStatusMessage(`Imported "${next.title}". Run Case Validator before playing or exporting.`);
    } catch {
      setErrorMessage('Import failed: invalid JSON file.');
    }
  };

  const handleExportValidated = () => {
    if (!isCurrentlyValidated) return;
    const json = JSON.stringify(caseDraft, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${caseDraft.caseId}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setStatusMessage(`Exported validated case pack "${caseDraft.caseId}.json".`);
  };

  const handleSaveToProfile = () => {
    if (!isCurrentlyValidated) return;
    const res = addCustomCasePack(caseDraft);
    if (res.ok) {
      setStatusMessage(`Saved "${caseDraft.title}" to your Profile Custom Case Packs.`);
    } else {
      setErrorMessage(res.error);
    }
  };

  const handlePlayValidated = () => {
    if (!isCurrentlyValidated) return;
    addCustomCasePack(caseDraft);
    startCase(caseDraft);
    navigate('/play');
  };

  const handleAddSuspect = () => {
    const idx = caseDraft.characters.length + 1;
    const newId = `char_custom_${idx}`;
    const newSuspect: Character = {
      id: newId,
      name: `Suspect ${idx}`,
      age: 36,
      occupation: 'Estate Guest',
      background: 'Present inside the premises during the evening window.',
      personality: 'Reserved and cautious.',
      speakingStyle: 'Measured, concise replies.',
      emotionalState: { primary: 'guarded', intensity: 40, composure: 70 },
      initialTrust: 45,
      stress: 35,
      cooperation: 55,
      publicTestimony: 'I remained in the main hall before 22:05 and heard nothing unusual.',
      knownFactIds: [],
      hiddenSecretIds: [],
      outfitPalette: { primary: '#171D29', secondary: '#252C36', accent: '#B89B65' },
      voicePitch: 1.0,
      isSuspect: true,
    };
    syncDraft({
      ...caseDraft,
      characters: [...caseDraft.characters, newSuspect],
    });
  };

  const handleAddLocation = () => {
    const idx = caseDraft.locations.length + 1;
    const newLoc: Location = {
      id: `loc_custom_${idx}`,
      name: `Wing Chamber ${idx}`,
      description: 'Additional scene room added in Case Studio.',
      zone: `Floor ${idx}`,
      scenePreset: 'study',
      connectedLocationIds: caseDraft.locations.map((l) => l.id),
      unlockedByDefault: true,
      ambientProfile: 'rain_window',
    };
    syncDraft({
      ...caseDraft,
      locations: [...caseDraft.locations, newLoc],
    });
  };

  const handleAddEvidence = () => {
    const idx = caseDraft.evidence.length + 1;
    const newEv: Evidence = {
      id: `ev_custom_${idx}`,
      name: `Custom Trace #${idx}`,
      category: 'physical',
      description: 'Newly logged piece of physical evidence.',
      locationId: caseDraft.locations[0]?.id ?? 'loc_study',
      discoveryCondition: { type: 'default', hotspotId: `hs_custom_${idx}` },
      inspectableDetails: [
        {
          id: `det_custom_${idx}`,
          label: 'Surface Inspection',
          detailText: 'Inspects fine residue along the edge.',
          revealsFactIds: [],
        },
      ],
      forensicPuzzleType: 'none',
      forensicFindings: 'Verified scene trace.',
      relatedEventIds: [],
      relatedCharacterIds: [caseDraft.culpritId],
      provenance: 'Collected inside primary crime scene.',
      relatedDeductionIds: [],
      isMisleading: false,
      misleadingExplanation: null,
    };
    syncDraft({
      ...caseDraft,
      evidence: [...caseDraft.evidence, newEv],
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <GameTopNav
        title="Sandbox Case Studio"
        subtitle="Author, import, structurally validate, and play custom PARADOX mysteries"
      />

      <main id="main-content" className="max-w-7xl w-full mx-auto px-6 py-8 flex flex-col gap-6">
        {/* Top Action & Validation Gate Bar */}
        <section className="noir-panel-brass p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditorMode('form')}
              className="px-3.5 py-2 text-xs uppercase tracking-[0.16em] border cursor-pointer"
              style={{
                borderColor:
                  editorMode === 'form' ? 'var(--accent-highlight)' : 'var(--border-subtle)',
                backgroundColor:
                  editorMode === 'form' ? 'rgba(184,155,101,0.16)' : 'var(--bg-secondary)',
              }}
            >
              Structured Form Builder
            </button>
            <button
              type="button"
              onClick={() => {
                setRawJson(JSON.stringify(caseDraft, null, 2));
                setEditorMode('json');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs uppercase tracking-[0.16em] border cursor-pointer"
              style={{
                borderColor:
                  editorMode === 'json' ? 'var(--accent-highlight)' : 'var(--border-subtle)',
                backgroundColor:
                  editorMode === 'json' ? 'rgba(184,155,101,0.16)' : 'var(--bg-secondary)',
              }}
            >
              <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
              Raw JSON Editor
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--accent-primary)] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportJson(e)}
              className="hidden"
              aria-label="Import custom case JSON"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRunValidator()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-[0.16em] border border-[var(--accent-info)] bg-[rgba(82,125,135,0.2)] text-[var(--text-primary)] hover:bg-[rgba(82,125,135,0.35)] cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[var(--accent-info)]" aria-hidden="true" />
              Validate & Solve Case
            </button>

            <button
              type="button"
              disabled={!isCurrentlyValidated}
              onClick={handleSaveToProfile}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs uppercase tracking-[0.16em] border border-[var(--border-strong)] bg-[var(--bg-secondary)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              Save Pack
            </button>

            <button
              type="button"
              disabled={!isCurrentlyValidated}
              onClick={handleExportValidated}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs uppercase tracking-[0.16em] border border-[var(--border-strong)] bg-[var(--bg-secondary)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export JSON
            </button>

            <button
              type="button"
              disabled={!isCurrentlyValidated}
              onClick={handlePlayValidated}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-[0.18em] font-semibold bg-[var(--accent-primary)] text-[#0a0b0f] hover:bg-[var(--accent-highlight)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              Play Case
            </button>
          </div>
        </section>

        {/* Validation Feedback */}
        {statusMessage && (
          <div
            role="status"
            className="p-3.5 border border-[var(--accent-info)] bg-[rgba(82,125,135,0.14)] text-xs flex items-center gap-2"
          >
            <CheckCircle2
              className="w-4 h-4 text-[var(--accent-info)] shrink-0"
              aria-hidden="true"
            />
            <span>
              {statusMessage} {serverValidationNote ? `· ${serverValidationNote}` : ''}
            </span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 border border-[var(--accent-danger)] bg-[rgba(143,48,59,0.2)] text-xs flex items-center gap-2"
          >
            <AlertCircle
              className="w-4 h-4 text-[var(--accent-danger)] shrink-0"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        )}

        {validationResult && !validationResult.valid && (
          <div
            role="alert"
            className="noir-panel p-4 border border-[var(--accent-danger)] flex flex-col gap-2"
          >
            <p className="font-mono-code text-xs uppercase tracking-[0.16em] text-[#ff9ba6]">
              Validation Blocked ({validationResult.errors.length} Error(s))
            </p>
            <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
              {validationResult.errors.map((err, i) => (
                <li key={`${err.code}-${i}`}>
                  <strong>[{err.path}]</strong> {err.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Editor Canvas */}
        {editorMode === 'json' ? (
          <section className="noir-panel p-5 flex flex-col gap-3">
            <label
              htmlFor="sandbox-json-editor"
              className="font-mono-code text-xs uppercase tracking-[0.18em] text-[var(--accent-primary)]"
            >
              Case Definition JSON (Draft 2020-12 / CaseSchema)
            </label>
            <textarea
              id="sandbox-json-editor"
              value={rawJson}
              onChange={(e) => handleJsonApply(e.target.value)}
              rows={24}
              spellCheck={false}
              className="w-full p-4 font-mono-code text-xs bg-[#07080c] border border-[var(--border-subtle)] text-[var(--text-primary)] leading-relaxed"
            />
          </section>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Metadata & Ground Truth Core */}
            <section className="noir-panel p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-mono-code uppercase text-[var(--accent-primary)]">
                  Case ID (slug)
                </span>
                <input
                  type="text"
                  value={caseDraft.caseId}
                  onChange={(e) => syncDraft({ ...caseDraft, caseId: e.target.value })}
                  className="px-3 py-2 bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-mono-code uppercase text-[var(--accent-primary)]">
                  Case Title
                </span>
                <input
                  type="text"
                  value={caseDraft.title}
                  onChange={(e) => syncDraft({ ...caseDraft, title: e.target.value })}
                  className="px-3 py-2 bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-mono-code uppercase text-[var(--accent-primary)]">
                  Difficulty
                </span>
                <select
                  value={caseDraft.difficulty}
                  onChange={(e) =>
                    syncDraft({ ...caseDraft, difficulty: e.target.value as DifficultyLevel })
                  }
                  className="px-3 py-2 bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                >
                  <option value="standard">Rookie (Standard)</option>
                  <option value="detective">Investigator (Detective)</option>
                  <option value="inspector">Master Detective (Inspector)</option>
                  <option value="mastermind">Paradox (Mastermind)</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-mono-code uppercase text-[var(--accent-primary)]">
                  Theme Preset
                </span>
                <select
                  value={caseDraft.themePreset ?? 'midnight-noir'}
                  onChange={(e) =>
                    syncDraft({ ...caseDraft, themePreset: e.target.value as ThemePreset })
                  }
                  className="px-3 py-2 bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                >
                  <option value="midnight-noir">Midnight Noir</option>
                  <option value="crimson-incident">Crimson Incident</option>
                  <option value="winter-silence">Winter Silence</option>
                  <option value="archive">Archive</option>
                  <option value="high-contrast">High Contrast</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-mono-code uppercase text-[var(--accent-primary)]">
                  Culprit Suspect
                </span>
                <select
                  value={caseDraft.culpritId}
                  onChange={(e) =>
                    syncDraft({
                      ...caseDraft,
                      culpritId: e.target.value,
                      proofConditions: {
                        ...caseDraft.proofConditions,
                        requiredCulpritId: e.target.value,
                      },
                    })
                  }
                  className="px-3 py-2 bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                >
                  {caseDraft.characters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.id})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-mono-code uppercase text-[var(--accent-primary)]">
                  Victim Name
                </span>
                <input
                  type="text"
                  value={caseDraft.victim.name}
                  onChange={(e) =>
                    syncDraft({
                      ...caseDraft,
                      victim: { ...caseDraft.victim, name: e.target.value },
                    })
                  }
                  className="px-3 py-2 bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                />
              </label>

              <label className="md:col-span-2 lg:col-span-3 flex flex-col gap-1 text-xs">
                <span className="font-mono-code uppercase text-[var(--accent-primary)]">
                  Motive Summary
                </span>
                <input
                  type="text"
                  value={caseDraft.motive.summary}
                  onChange={(e) =>
                    syncDraft({
                      ...caseDraft,
                      motive: { ...caseDraft.motive, summary: e.target.value },
                    })
                  }
                  className="px-3 py-2 bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                />
              </label>
            </section>

            {/* Suspects Builder */}
            <section className="noir-panel p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg">
                  Suspects & Characters ({caseDraft.characters.length})
                </h2>
                <button
                  type="button"
                  onClick={handleAddSuspect}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--border-strong)] bg-[var(--bg-secondary)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add Suspect
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {caseDraft.characters.map((char, idx) => (
                  <div
                    key={char.id}
                    className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-code text-[11px] text-[var(--accent-primary)]">
                        {char.id}
                        {char.id === caseDraft.culpritId ? ' · CULPRIT' : ''}
                      </span>
                      {caseDraft.characters.length > 2 && char.id !== caseDraft.culpritId && (
                        <button
                          type="button"
                          onClick={() =>
                            syncDraft({
                              ...caseDraft,
                              characters: caseDraft.characters.filter((_, i) => i !== idx),
                            })
                          }
                          aria-label={`Remove ${char.name}`}
                          className="p-1 text-[var(--text-secondary)] hover:text-[var(--accent-danger)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      aria-label={`Suspect ${idx + 1} name`}
                      value={char.name}
                      onChange={(e) => {
                        const updated = [...caseDraft.characters];
                        updated[idx] = { ...char, name: e.target.value };
                        syncDraft({ ...caseDraft, characters: updated });
                      }}
                      className="px-2.5 py-1.5 text-xs bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                    />
                    <input
                      type="text"
                      aria-label={`Suspect ${idx + 1} occupation`}
                      value={char.occupation}
                      onChange={(e) => {
                        const updated = [...caseDraft.characters];
                        updated[idx] = { ...char, occupation: e.target.value };
                        syncDraft({ ...caseDraft, characters: updated });
                      }}
                      className="px-2.5 py-1.5 text-xs bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                    />
                    <textarea
                      rows={2}
                      aria-label={`Suspect ${idx + 1} public testimony`}
                      value={char.publicTestimony}
                      onChange={(e) => {
                        const updated = [...caseDraft.characters];
                        updated[idx] = { ...char, publicTestimony: e.target.value };
                        syncDraft({ ...caseDraft, characters: updated });
                      }}
                      className="px-2.5 py-1.5 text-xs bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Locations & Evidence */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="noir-panel p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg">Locations ({caseDraft.locations.length})</h2>
                  <button
                    type="button"
                    onClick={handleAddLocation}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--border-strong)] bg-[var(--bg-secondary)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Add Location
                  </button>
                </div>
                <div className="space-y-3">
                  {caseDraft.locations.map((loc, idx) => (
                    <div
                      key={loc.id}
                      className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col gap-2"
                    >
                      <span className="font-mono-code text-[10px] text-[var(--accent-primary)]">
                        {loc.id}
                      </span>
                      <input
                        type="text"
                        value={loc.name}
                        onChange={(e) => {
                          const updated = [...caseDraft.locations];
                          updated[idx] = { ...loc, name: e.target.value };
                          syncDraft({ ...caseDraft, locations: updated });
                        }}
                        className="px-2.5 py-1.5 text-xs bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                      />
                    </div>
                  ))}
                </div>
              </section>

              <section className="noir-panel p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg">Evidence ({caseDraft.evidence.length})</h2>
                  <button
                    type="button"
                    onClick={handleAddEvidence}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--border-strong)] bg-[var(--bg-secondary)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Add Evidence
                  </button>
                </div>
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {caseDraft.evidence.map((ev, idx) => (
                    <div
                      key={ev.id}
                      className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-code text-[10px] text-[var(--accent-primary)]">
                          {ev.id}
                        </span>
                        <div className="flex gap-1.5">
                          <select
                            aria-label={`${ev.name} category`}
                            value={ev.category}
                            onChange={(e) => {
                              const updated = [...caseDraft.evidence];
                              updated[idx] = {
                                ...ev,
                                category: e.target.value as EvidenceCategory,
                              };
                              syncDraft({ ...caseDraft, evidence: updated });
                            }}
                            className="px-2 py-0.5 text-[11px] bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                          >
                            <option value="physical">physical</option>
                            <option value="document">document</option>
                            <option value="digital">digital</option>
                            <option value="forensic">forensic</option>
                            <option value="financial">financial</option>
                            <option value="personal">personal</option>
                            <option value="audio">audio</option>
                          </select>
                          <select
                            aria-label={`${ev.name} forensic puzzle`}
                            value={ev.forensicPuzzleType}
                            onChange={(e) => {
                              const updated = [...caseDraft.evidence];
                              updated[idx] = {
                                ...ev,
                                forensicPuzzleType: e.target.value as ForensicPuzzleType,
                              };
                              syncDraft({ ...caseDraft, evidence: updated });
                            }}
                            className="px-2 py-0.5 text-[11px] bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                          >
                            <option value="none">none</option>
                            <option value="uv_scan">uv_scan</option>
                            <option value="fingerprint">fingerprint</option>
                            <option value="cipher">cipher</option>
                            <option value="audio_spectrum">audio_spectrum</option>
                            <option value="timeline_align">timeline_align</option>
                            <option value="chemical_trace">chemical_trace</option>
                            <option value="document_compare">document_compare</option>
                          </select>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={ev.name}
                        onChange={(e) => {
                          const updated = [...caseDraft.evidence];
                          updated[idx] = { ...ev, name: e.target.value };
                          syncDraft({ ...caseDraft, evidence: updated });
                        }}
                        className="px-2.5 py-1.5 text-xs bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                      />
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
