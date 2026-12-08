import React, { useCallback, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Edit3,
  FileText,
  HelpCircle,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  StickyNote,
  Trash2,
  UserRound,
} from 'lucide-react';
import { audioEngine } from '../audio';
import type { GroundTruth } from '../game/core/types';
import {
  getAvailableForensicPuzzles,
  getDiscoverableEvidenceForLocation,
  getUninspectedEvidence,
} from '../game/evidence';
import { useGameStore } from '../stores/useGameStore';
import { getVisibleTimelineEvents } from './types';

export interface DetectiveJournalProps {
  caseDef?: GroundTruth;
  className?: string;
}

type JournalSection =
  | 'all'
  | 'overview'
  | 'evidence'
  | 'characters'
  | 'transcripts'
  | 'locations'
  | 'timeline'
  | 'notes'
  | 'objectives'
  | 'questions';

const SECTION_TABS: ReadonlyArray<{ id: JournalSection; label: string }> = [
  { id: 'all', label: 'All Archive' },
  { id: 'overview', label: 'Case Overview' },
  { id: 'evidence', label: 'Evidence' },
  { id: 'characters', label: 'Characters' },
  { id: 'transcripts', label: 'Transcripts' },
  { id: 'locations', label: 'Locations' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'notes', label: 'Notes' },
  { id: 'objectives', label: 'Objectives' },
  { id: 'questions', label: 'Open Questions' },
];

export function DetectiveJournal({
  caseDef: propCase,
  className = '',
}: DetectiveJournalProps): React.ReactElement {
  const storeCase = useGameStore((s) => s.activeCase);
  const currentLocationId = useGameStore((s) => s.currentLocationId);
  const discoveredEvidenceIds = useGameStore((s) => s.discoveredEvidenceIds);
  const inspectedEvidenceIds = useGameStore((s) => s.inspectedEvidenceIds);
  const solvedForensicIds = useGameStore((s) => s.solvedForensicIds);
  const discoveredFactIds = useGameStore((s) => s.discoveredFactIds);
  const unlockedLocationIds = useGameStore((s) => s.unlockedLocationIds);
  const unlockedDeductionIds = useGameStore((s) => s.unlockedDeductionIds);
  const characterStates = useGameStore((s) => s.characterStates);
  const dialogueHistory = useGameStore((s) => s.dialogueHistory);
  const notes = useGameStore((s) => s.notes);
  const addNote = useGameStore((s) => s.addNote);
  const updateNote = useGameStore((s) => s.updateNote);
  const deleteNote = useGameStore((s) => s.deleteNote);

  const activeCase = propCase ?? storeCase;

  const [searchQuery, setSearchQuery] = useState('');
  const [activeSection, setActiveSection] = useState<JournalSection>('all');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteLinkedIds, setNoteLinkedIds] = useState<string[]>([]);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');

  const query = searchQuery.trim().toLowerCase();
  const matchesQuery = useCallback(
    (...fields: Array<string | undefined | null>) => {
      if (!query) return true;
      return fields.some((f) => (f ?? '').toLowerCase().includes(query));
    },
    [query],
  );

  const disclosedByChar = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const [id, state] of Object.entries(characterStates)) {
      out[id] = state.disclosedFactIds;
    }
    return out;
  }, [characterStates]);

  const discoveredEvidence = useMemo(() => {
    if (!activeCase) return [];
    const set = new Set(discoveredEvidenceIds);
    return activeCase.evidence.filter(
      (ev) => set.has(ev.id) && matchesQuery(ev.name, ev.description, ev.provenance, ev.category),
    );
  }, [activeCase, discoveredEvidenceIds, matchesQuery]);

  const visibleTimeline = useMemo(() => {
    if (!activeCase) return [];
    return getVisibleTimelineEvents(
      activeCase,
      discoveredEvidenceIds,
      discoveredFactIds,
      disclosedByChar,
    ).filter((evt) => matchesQuery(evt.title, evt.description, evt.timestamp));
  }, [activeCase, discoveredEvidenceIds, discoveredFactIds, disclosedByChar, matchesQuery]);

  const unresolvedQuestions = useMemo(() => {
    if (!activeCase) return [];
    const progress = {
      currentLocationId,
      discoveredEvidenceIds,
      inspectedEvidenceIds,
      solvedForensicIds,
      discoveredFactIds,
      unlockedLocationIds,
      unlockedDeductionIds,
      characterStates,
    };

    const questions: string[] = [];
    for (const locId of unlockedLocationIds) {
      const discoverable = getDiscoverableEvidenceForLocation(activeCase, locId, progress);
      if (discoverable.length > 0) {
        const locName = activeCase.locations.find((l) => l.id === locId)?.name ?? locId;
        questions.push(`${discoverable.length} uncollected lead(s) remain inside ${locName}.`);
      }
    }

    const uninspected = getUninspectedEvidence(activeCase, progress);
    for (const ev of uninspected) {
      questions.push(`Exhibit "${ev.name}" has not yet undergone close inspection.`);
    }

    const openForensics = getAvailableForensicPuzzles(activeCase, progress);
    for (const ev of openForensics) {
      questions.push(`Forensic analysis (${ev.forensicPuzzleType}) is pending for "${ev.name}".`);
    }

    const uninterviewed = activeCase.characters.filter(
      (c) => (characterStates[c.id]?.interviewCount ?? 0) === 0,
    );
    for (const char of uninterviewed) {
      questions.push(`Suspect ${char.name} has not yet been formally interviewed.`);
    }

    const lockedLocations = activeCase.locations.filter((l) => !unlockedLocationIds.includes(l.id));
    if (lockedLocations.length > 0) {
      questions.push(
        `${lockedLocations.length} sealed location(s) await access credentials or key leads.`,
      );
    }

    return questions.filter((q) => matchesQuery(q));
  }, [
    activeCase,
    currentLocationId,
    discoveredEvidenceIds,
    inspectedEvidenceIds,
    solvedForensicIds,
    discoveredFactIds,
    unlockedLocationIds,
    unlockedDeductionIds,
    characterStates,
    matchesQuery,
  ]);

  if (!activeCase) {
    return (
      <section className={`noir-panel p-6 text-center text-[#969BA8] ${className}`}>
        Load an active investigation case to open your Detective Journal.
      </section>
    );
  }

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteBody.trim()) return;
    addNote(noteTitle.trim() || 'Investigative Note', noteBody.trim(), noteLinkedIds);
    setNoteTitle('');
    setNoteBody('');
    setNoteLinkedIds([]);
    audioEngine.playSfx('paper_rustle');
  };

  const handleSaveEdit = (id: string) => {
    updateNote(id, {
      title: editTitle.trim() || 'Investigative Note',
      body: editBody.trim(),
    });
    setEditingNoteId(null);
    audioEngine.playSfx('ui_select');
  };

  const toggleNoteLink = (entityId: string) => {
    setNoteLinkedIds((prev) =>
      prev.includes(entityId) ? prev.filter((id) => id !== entityId) : [...prev, entityId],
    );
  };

  const shouldShow = (section: Exclude<JournalSection, 'all'>) =>
    activeSection === 'all' || activeSection === section;

  const filteredCharacters = activeCase.characters.filter((c) =>
    matchesQuery(c.name, c.occupation, c.background, c.publicTestimony),
  );
  const filteredTranscripts = dialogueHistory.filter((d) => {
    const charName = activeCase.characters.find((c) => c.id === d.characterId)?.name ?? '';
    return matchesQuery(d.text, charName, d.speaker);
  });
  const filteredLocations = activeCase.locations.filter(
    (loc) =>
      unlockedLocationIds.includes(loc.id) && matchesQuery(loc.name, loc.zone, loc.description),
  );
  const filteredNotes = notes.filter((n) => matchesQuery(n.title, n.body));
  const unlockedDeductions = activeCase.decisiveDeductions.filter(
    (d) => unlockedDeductionIds.includes(d.id) && matchesQuery(d.title, d.conclusion),
  );

  return (
    <section
      aria-label="Detective Journal"
      className={`noir-panel flex flex-col gap-4 p-5 ${className}`}
    >
      {/* Archive Header & Full-Text Search */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252C36] pb-3.5">
        <div className="flex items-center gap-3">
          <BookOpen size={20} className="text-[#D7BE91]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-base font-semibold tracking-wider text-[#E9E3D8]">
              DETECTIVE ARCHIVE JOURNAL
            </h2>
            <p className="font-editorial text-sm italic text-[#969BA8]">
              {activeCase.title} — Field Dossier & Hypotheses
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-2.5 text-[#969BA8]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Full-text archive search..."
            aria-label="Search detective journal"
            className="w-full rounded border border-[#252C36] bg-[#0A0B0F] py-1.5 pl-9 pr-3 text-xs text-[#E9E3D8]"
          />
        </div>
      </header>

      {/* Section Filter Tabs */}
      <nav aria-label="Journal sections" className="flex flex-wrap gap-1.5">
        {SECTION_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSection(tab.id)}
            aria-pressed={activeSection === tab.id}
            className={`rounded px-2.5 py-1 text-xs ${
              activeSection === tab.id
                ? 'bg-[#B89B65]/25 text-[#D7BE91] ring-1 ring-[#B89B65]/50'
                : 'bg-[#101218] text-[#969BA8] hover:text-[#E9E3D8]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="space-y-5">
        {/* 1. Case Overview */}
        {shouldShow('overview') &&
          matchesQuery(
            activeCase.title,
            activeCase.incident.title,
            activeCase.incident.summary,
            activeCase.victim.name,
            activeCase.victim.causeOfDeath,
          ) && (
            <section className="rounded-md border border-[#252C36] bg-[#101218] p-4">
              <h3 className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
                <FileText size={14} aria-hidden="true" /> Case Overview
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#E9E3D8]">
                {activeCase.synopsis ?? activeCase.incident.summary}
              </p>
              <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                <div className="rounded bg-[#171D29] p-2.5">
                  <dt className="text-[#969BA8]">Victim</dt>
                  <dd className="mt-0.5 font-semibold text-[#E9E3D8]">
                    {activeCase.victim.name} ({activeCase.victim.occupation})
                  </dd>
                </div>
                <div className="rounded bg-[#171D29] p-2.5">
                  <dt className="text-[#969BA8]">Cause & Time Window</dt>
                  <dd className="mt-0.5 font-semibold text-[#E9E3D8]">
                    {activeCase.victim.causeOfDeath} ·{' '}
                    {activeCase.victim.timeOfDeathWindow.earliest}–
                    {activeCase.victim.timeOfDeathWindow.latest}
                  </dd>
                </div>
                <div className="rounded bg-[#171D29] p-2.5">
                  <dt className="text-[#969BA8]">Discovery & Weather</dt>
                  <dd className="mt-0.5 font-semibold text-[#E9E3D8]">
                    {activeCase.incident.discoveryTime} ·{' '}
                    {activeCase.incident.weather ?? 'Overcast'}
                  </dd>
                </div>
              </dl>
            </section>
          )}

        {/* 2. Discovered Evidence */}
        {shouldShow('evidence') && (
          <section className="rounded-md border border-[#252C36] bg-[#101218] p-4">
            <h3 className="font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              Discovered Evidence ({discoveredEvidence.length})
            </h3>
            {discoveredEvidence.length === 0 ? (
              <p className="mt-2 text-xs text-[#969BA8]">No matching evidence logged yet.</p>
            ) : (
              <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                {discoveredEvidence.map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded border border-[#252C36] bg-[#171D29] p-3 text-xs"
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-[#E9E3D8]">{ev.name}</span>
                      <span className="uppercase text-[#527D87]">{ev.category}</span>
                    </div>
                    <p className="mt-1 text-[#969BA8]">{ev.description}</p>
                    {solvedForensicIds.includes(ev.id) && (
                      <p className="mt-1.5 text-[#D7BE91]">Forensic Note: {ev.forensicFindings}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* 3. Character Profiles */}
        {shouldShow('characters') && (
          <section className="rounded-md border border-[#252C36] bg-[#101218] p-4">
            <h3 className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              <UserRound size={14} aria-hidden="true" /> Character Profiles (
              {filteredCharacters.length})
            </h3>
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              {filteredCharacters.map((char) => {
                const state = characterStates[char.id];
                return (
                  <article
                    key={char.id}
                    className="rounded border border-[#252C36] bg-[#171D29] p-3 text-xs"
                  >
                    <div className="flex justify-between">
                      <span className="font-semibold text-[#E9E3D8]">{char.name}</span>
                      <span className="text-[#D7BE91]">{char.occupation}</span>
                    </div>
                    <p className="mt-1 text-[#969BA8]">{char.background}</p>
                    <p className="mt-1.5 italic text-[#E9E3D8]/85">“{char.publicTestimony}”</p>
                    {state && state.disclosedFactIds.length > 0 && (
                      <p className="mt-1.5 text-[11px] text-[#527D87]">
                        Disclosed Facts: {state.disclosedFactIds.join(', ')}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* 4. Interview Transcripts */}
        {shouldShow('transcripts') && (
          <section className="rounded-md border border-[#252C36] bg-[#101218] p-4">
            <h3 className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              <MessageSquare size={14} aria-hidden="true" /> Interview Transcripts (
              {filteredTranscripts.length})
            </h3>
            {filteredTranscripts.length === 0 ? (
              <p className="mt-2 text-xs text-[#969BA8]">
                No recorded interrogation exchanges match.
              </p>
            ) : (
              <ul className="mt-2.5 max-h-56 space-y-2 overflow-y-auto text-xs">
                {filteredTranscripts.map((entry) => {
                  const charName =
                    activeCase.characters.find((c) => c.id === entry.characterId)?.name ??
                    entry.characterId;
                  return (
                    <li
                      key={entry.id}
                      className="rounded border border-[#252C36] bg-[#171D29] p-2.5"
                    >
                      <span className="font-semibold text-[#D7BE91]">
                        {entry.speaker === 'player' ? `Detective → ${charName}` : charName}:
                      </span>{' '}
                      <span className="text-[#E9E3D8]">{entry.text}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* 5. Locations */}
        {shouldShow('locations') && (
          <section className="rounded-md border border-[#252C36] bg-[#101218] p-4">
            <h3 className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              <MapPin size={14} aria-hidden="true" /> Accessible Locations (
              {filteredLocations.length})
            </h3>
            <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              {filteredLocations.map((loc) => (
                <li
                  key={loc.id}
                  className="rounded border border-[#252C36] bg-[#171D29] p-3 text-xs"
                >
                  <div className="font-semibold text-[#E9E3D8]">{loc.name}</div>
                  <div className="text-[11px] text-[#527D87]">{loc.zone}</div>
                  <p className="mt-1 text-[#969BA8]">{loc.description}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 6. Timeline Summary */}
        {shouldShow('timeline') && (
          <section className="rounded-md border border-[#252C36] bg-[#101218] p-4">
            <h3 className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              <CalendarClock size={14} aria-hidden="true" /> Known Timeline Summary (
              {visibleTimeline.length})
            </h3>
            <ul className="mt-2.5 space-y-2 text-xs">
              {visibleTimeline.map((evt) => (
                <li key={evt.id} className="rounded border border-[#252C36] bg-[#171D29] p-2.5">
                  <span className="font-mono-code text-[#D7BE91]">{evt.timestamp}</span> —{' '}
                  <strong className="text-[#E9E3D8]">{evt.title}</strong>
                  <p className="mt-0.5 text-[#969BA8]">{evt.description}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 7. Hypotheses & Personal Notes (CRUD via useGameStore) */}
        {shouldShow('notes') && (
          <section className="rounded-md border border-[#B89B65]/40 bg-[#101218] p-4">
            <h3 className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              <StickyNote size={14} aria-hidden="true" /> Hypotheses & Personal Notes (
              {filteredNotes.length})
            </h3>

            <form
              onSubmit={handleAddNote}
              className="mt-3 space-y-2 rounded border border-[#252C36] bg-[#0A0B0F] p-3"
            >
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note heading (e.g. Clock Discrepancy Theory)"
                aria-label="Journal note title"
                maxLength={160}
                className="w-full rounded border border-[#252C36] bg-[#101218] px-2.5 py-1.5 text-xs text-[#E9E3D8]"
              />
              <textarea
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Record observations, timeline gaps, or hypothesis links..."
                aria-label="Journal note body"
                rows={2}
                maxLength={4000}
                className="w-full rounded border border-[#252C36] bg-[#101218] px-2.5 py-1.5 text-xs text-[#E9E3D8]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {activeCase.characters.map((c) => {
                    const linked = noteLinkedIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleNoteLink(c.id)}
                        aria-pressed={linked}
                        className={`rounded px-2 py-0.5 text-[10px] ${
                          linked ? 'bg-[#B89B65]/25 text-[#D7BE91]' : 'bg-[#171D29] text-[#969BA8]'
                        }`}
                      >
                        @{c.name}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded border border-[#B89B65] bg-[#B89B65]/20 px-3 py-1 text-xs font-semibold text-[#D7BE91]"
                >
                  <Plus size={12} aria-hidden="true" /> Save Note
                </button>
              </div>
            </form>

            <ul className="mt-3 space-y-2">
              {filteredNotes.map((note) => {
                const isEditing = editingNoteId === note.id;
                return (
                  <li
                    key={note.id}
                    data-testid={`journal-note-${note.id}`}
                    className="rounded border border-[#252C36] bg-[#171D29] p-3 text-xs"
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          aria-label="Edit note title"
                          className="w-full rounded border border-[#252C36] bg-[#0A0B0F] px-2 py-1 text-xs text-[#E9E3D8]"
                        />
                        <textarea
                          value={editBody}
                          onChange={(e) => setEditBody(e.target.value)}
                          aria-label="Edit note body"
                          rows={2}
                          className="w-full rounded border border-[#252C36] bg-[#0A0B0F] px-2 py-1 text-xs text-[#E9E3D8]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(note.id)}
                            className="rounded border border-[#B89B65] bg-[#B89B65]/20 px-2.5 py-1 text-xs text-[#D7BE91]"
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="rounded border border-[#252C36] px-2.5 py-1 text-xs text-[#969BA8]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-semibold text-[#E9E3D8]">{note.title}</h4>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(note.id);
                                setEditTitle(note.title);
                                setEditBody(note.body);
                              }}
                              aria-label={`Edit note ${note.title}`}
                              className="rounded p-1 text-[#969BA8] hover:bg-[#101218] hover:text-[#D7BE91]"
                            >
                              <Edit3 size={12} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteNote(note.id);
                                audioEngine.playSfx('ui_select');
                              }}
                              aria-label={`Delete note ${note.title}`}
                              className="rounded p-1 text-[#969BA8] hover:bg-[#8F303B]/30 hover:text-[#F2A3AC]"
                            >
                              <Trash2 size={12} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-[#969BA8]">{note.body}</p>
                        {note.linkedEntityIds.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {note.linkedEntityIds.map((eid) => {
                              const label =
                                activeCase.characters.find((c) => c.id === eid)?.name ?? eid;
                              return (
                                <span
                                  key={eid}
                                  className="rounded bg-[#101218] px-1.5 py-0.5 text-[10px] text-[#D7BE91]"
                                >
                                  @{label}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* 8. Completed Objectives */}
        {shouldShow('objectives') && (
          <section className="rounded-md border border-[#252C36] bg-[#101218] p-4">
            <h3 className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              <CheckCircle2 size={14} aria-hidden="true" /> Completed Objectives & Deductions (
              {unlockedDeductions.length})
            </h3>
            <ul className="mt-2.5 space-y-2 text-xs">
              {unlockedDeductions.map((ded) => (
                <li key={ded.id} className="rounded border border-[#527D87]/50 bg-[#171D29] p-3">
                  <div className="font-semibold text-[#95C6D1]">{ded.title}</div>
                  <p className="mt-0.5 text-[#E9E3D8]">{ded.conclusion}</p>
                </li>
              ))}
              {unlockedDeductions.length === 0 && (
                <li className="text-[#969BA8]">
                  No decisive deductions finalized yet. Inspect exhibits and unlock suspect facts.
                </li>
              )}
            </ul>
          </section>
        )}

        {/* 9. Unresolved Questions */}
        {shouldShow('questions') && (
          <section className="rounded-md border border-[#252C36] bg-[#101218] p-4">
            <h3 className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              <HelpCircle size={14} aria-hidden="true" /> Unresolved Questions (
              {unresolvedQuestions.length})
            </h3>
            {unresolvedQuestions.length === 0 ? (
              <p className="mt-2 text-xs text-[#95C6D1]">
                All primary scene leads, inspections, and forensic tracks have been reviewed.
              </p>
            ) : (
              <ul className="mt-2.5 list-disc space-y-1 pl-5 text-xs text-[#969BA8]">
                {unresolvedQuestions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </section>
  );
}
