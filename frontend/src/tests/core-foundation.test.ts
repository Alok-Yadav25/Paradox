import fc from 'fast-check';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import sampleCaseRaw from '../../../shared/fixtures/sample_case.json';
import { KnowledgeGraph } from '../game/core/graph';
import { getUtcDailySeed, hashSeed, mulberry32, SeededRng } from '../game/core/rng';
import {
  AccusationSubmissionSchema,
  DialogueResponseSchema,
  parseCaseDefinition,
  SaveGameSchema,
} from '../game/core/schemas';
import {
  createParadoxDb,
  exportArchiveJson,
  importArchiveJson,
  listValidSaves,
  loadSaveSlot,
  MAX_EXPORT_IMPORT_BYTES,
  saveAutoSave,
  SaveImportError,
  saveManualSlot,
  StorageQuotaError,
  wipeAllLocalSaves,
} from '../persistence/db';
import { buildOfflineDialogueResponse, ParadoxApiClient } from '../services/apiClient';
import { useGameStore } from '../stores/useGameStore';
import { computeDetectiveRank, useProfileStore } from '../stores/useProfileStore';
import { useSettingsStore } from '../stores/useSettingsStore';

describe('PARADOX Phase 1 Foundation', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame();
    useSettingsStore.getState().resetSettings();
    useProfileStore.getState().resetProfile();
  });

  describe('Deterministic PRNG & Daily Seed', () => {
    it('produces identical float sequences for matching seeds', () => {
      const a = mulberry32('paradox-ch1-1928');
      const b = mulberry32('paradox-ch1-1928');
      const seqA = Array.from({ length: 12 }, () => a());
      const seqB = Array.from({ length: 12 }, () => b());
      expect(seqA).toEqual(seqB);
      for (const value of seqA) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
      }
    });

    it('satisfies deterministic invariants across arbitrary seeds with fast-check', () => {
      fc.assert(
        fc.property(fc.string(), fc.integer({ min: 0, max: 50 }), (seed, min) => {
          const max = min + 25;
          const rng1 = new SeededRng(seed);
          const rng2 = new SeededRng(seed);
          const value1 = rng1.int(min, max);
          const value2 = rng2.int(min, max);
          expect(value1).toBe(value2);
          expect(value1).toBeGreaterThanOrEqual(min);
          expect(value1).toBeLessThanOrEqual(max);

          const original = [1, 2, 3, 4, 5, 6];
          const shuffled1 = rng1.shuffle(original);
          const shuffled2 = rng2.shuffle(original);
          expect(shuffled1).toEqual(shuffled2);
          expect(original).toEqual([1, 2, 3, 4, 5, 6]);
          expect([...shuffled1].sort((x, y) => x - y)).toEqual(original);
        }),
        { numRuns: 40 },
      );
    });

    it('forks independent sub-streams without advancing parent RNG', () => {
      const parentA = new SeededRng('master-seed');
      const parentB = new SeededRng('master-seed');
      const forked = parentA.fork('evidence-placement');
      expect(forked.next()).not.toBe(parentA.next());
      expect(parentB.next()).toBeTypeOf('number');

      const child1 = parentA.fork('branch');
      const child2 = parentB.fork('branch');
      expect(child1.int(1, 1000)).toBe(child2.int(1, 1000));
    });

    it('generates stable UTC daily seeds across the same calendar day', () => {
      const morning = getUtcDailySeed(new Date('2026-12-07T00:05:00Z'));
      const night = getUtcDailySeed(new Date('2026-12-07T23:59:59Z'));
      const nextDay = getUtcDailySeed(new Date('2026-12-08T00:00:01Z'));

      expect(morning).toEqual(night);
      expect(morning.dateKey).toBe('2026-12-07');
      expect(nextDay.dateKey).toBe('2026-12-08');
      expect(morning.seedNumber).toBe(hashSeed(morning.seedString));
      expect(morning.seedNumber).not.toBe(nextDay.seedNumber);
    });
  });

  describe('Shared Contracts & Zod Validation', () => {
    it('validates shared/fixtures/sample_case.json cleanly', () => {
      const parsed = parseCaseDefinition(sampleCaseRaw);
      expect(parsed.caseId).toBe('ch01_clockmakers_chime');
      expect(parsed.culpritId).toBe('char_julian_knox');
      expect(parsed.characters).toHaveLength(3);
      expect(parsed.evidence).toHaveLength(5);
    });

    it('rejects malformed case definitions and invalid accusation payloads', () => {
      expect(() => parseCaseDefinition({ ...sampleCaseRaw, schemaVersion: 'bad' })).toThrow();
      expect(() => parseCaseDefinition({ ...sampleCaseRaw, characters: [] })).toThrow();

      const validAccusation = AccusationSubmissionSchema.safeParse({
        culpritId: 'char_julian_knox',
        motiveId: 'mot_embezzlement_coverup',
        opportunityEventId: 'evt_study_assault',
        supportingEvidenceIds: ['ev_shattered_pendulum', 'ev_embezzlement_ledger'],
        contradictoryTestimonyIds: ['test_julian_alibi'],
        keyEventIds: ['evt_study_assault'],
        explanation: 'Julian forged the UV ledger and moved the clock hands after 22:18.',
      });
      expect(validAccusation.success).toBe(true);

      const invalidAccusation = AccusationSubmissionSchema.safeParse({
        culpritId: 'char_julian_knox',
        motiveId: 'mot_embezzlement_coverup',
        opportunityEventId: 'evt_study_assault',
        supportingEvidenceIds: [],
        contradictoryTestimonyIds: [],
        keyEventIds: [],
        explanation: 'short',
      });
      expect(invalidAccusation.success).toBe(false);
    });
  });

  describe('KnowledgeGraph Queries', () => {
    it('supports path finding, contradiction detection, and subgraph extraction', () => {
      const parsedCase = parseCaseDefinition(sampleCaseRaw);
      const graph = new KnowledgeGraph(parsedCase.knowledgeGraph);

      expect(graph.nodeCount).toBe(parsedCase.knowledgeGraph.nodes.length);
      expect(graph.edgeCount).toBe(parsedCase.knowledgeGraph.edges.length);

      const contradictions = graph.findContradictions('test_julian_alibi');
      expect(contradictions).toHaveLength(1);
      expect(contradictions[0]?.sourceNode.refId).toBe('ev_shattered_pendulum');

      const shortestUndirected = graph.findShortestPath(
        'ev_embezzlement_ledger',
        'mot_embezzlement_coverup',
      );
      expect(shortestUndirected).not.toBeNull();
      expect(shortestUndirected?.edges[0]?.type).toBe('SUPPORTS');

      const supporting = graph.getSupportingEvidence('mot_embezzlement_coverup');
      expect(supporting.map((n) => n.refId)).toContain('ev_embezzlement_ledger');

      const hiddenExcluded = graph.findShortestPath('char_julian_knox', 'evt_study_assault', {
        directed: true,
        includeHidden: false,
      });
      expect(hiddenExcluded).toBeNull();

      const subgraph = graph.getSubgraph(new Set(['node_ev_ledger', 'node_mot_coverup']));
      expect(subgraph.nodes).toHaveLength(2);
      expect(subgraph.edges).toHaveLength(1);
    });
  });

  describe('Dexie Persistence, Checksums & JSON Export/Import', () => {
    it('saves, loads, exports, imports, detects corruption, and wipes cleanly', async () => {
      const db = createParadoxDb(`ParadoxTestDB_${Date.now()}_${Math.random()}`);
      const parsedCase = parseCaseDefinition(sampleCaseRaw);

      useGameStore.getState().startCase(parsedCase);
      useGameStore.getState().discoverEvidence('ev_shattered_pendulum');
      useGameStore.getState().discoverEvidence('ev_brass_key');
      useGameStore.getState().inspectEvidence('ev_shattered_pendulum');

      const snapshot = useGameStore.getState().buildSaveSnapshot('auto', 0);
      expect(SaveGameSchema.safeParse(snapshot).success).toBe(true);

      const savedAuto = await saveAutoSave(snapshot, db);
      await saveManualSlot(1, snapshot, db);

      const loaded = await loadSaveSlot(savedAuto.saveId, db);
      expect(loaded.corrupted).toBe(false);
      expect(loaded.save?.discoveredEvidenceIds).toContain('ev_brass_key');

      // Corrupt checksum simulation
      await db.saves.put({
        ...savedAuto,
        saveId: 'corrupt_slot',
        discoveredFactIds: ['tampered_fact'],
      });
      const corruptCheck = await loadSaveSlot('corrupt_slot', db);
      expect(corruptCheck.corrupted).toBe(true);
      expect(corruptCheck.save).toBeNull();

      const listed = await listValidSaves(db);
      expect(listed.corruptedIds).toEqual(['corrupt_slot']);
      expect(listed.saves.length).toBe(2);

      // Export & import into fresh DB
      const exportedJson = await exportArchiveJson(db);
      const targetDb = createParadoxDb(`ParadoxImportDB_${Date.now()}_${Math.random()}`);
      const importResult = await importArchiveJson(exportedJson, targetDb);
      expect(importResult.importedSaves).toBe(2);
      expect(importResult.skippedCorruptSaves).toBe(0);

      // Size guard > 2MB
      const oversizedPayload = 'x'.repeat(MAX_EXPORT_IMPORT_BYTES + 128);
      await expect(importArchiveJson(oversizedPayload, targetDb)).rejects.toBeInstanceOf(
        SaveImportError,
      );

      // Invalid JSON guard
      await expect(importArchiveJson('{invalid-json', targetDb)).rejects.toBeInstanceOf(
        SaveImportError,
      );

      // Complete wipe
      await wipeAllLocalSaves(db);
      const afterWipe = await listValidSaves(db);
      expect(afterWipe.saves).toHaveLength(0);
      expect(afterWipe.corruptedIds).toHaveLength(0);

      await db.delete();
      await targetDb.delete();
    });

    it('surfaces friendly StorageQuotaError when IndexedDB hits quota', async () => {
      const db = createParadoxDb(`ParadoxQuotaDB_${Date.now()}_${Math.random()}`);
      const parsedCase = parseCaseDefinition(sampleCaseRaw);
      useGameStore.getState().startCase(parsedCase);
      const snapshot = useGameStore.getState().buildSaveSnapshot('auto', 0);

      const quotaErr = new Error('Storage quota exceeded');
      quotaErr.name = 'QuotaExceededError';
      vi.spyOn(db.saves, 'put').mockRejectedValueOnce(quotaErr);

      await expect(saveAutoSave(snapshot, db)).rejects.toBeInstanceOf(StorageQuotaError);
      await db.delete();
    });
  });

  describe('Stores & Offline API Fallback', () => {
    it('evaluates accusations and updates locations, deductions, and detective rank', () => {
      const parsedCase = parseCaseDefinition(sampleCaseRaw);
      const game = useGameStore.getState();
      game.startCase(parsedCase);

      expect(useGameStore.getState().moveToLocation('loc_conservatory')).toBe(false);
      useGameStore.getState().discoverEvidence('ev_brass_key');
      expect(useGameStore.getState().moveToLocation('loc_conservatory')).toBe(true);

      useGameStore.getState().discoverEvidence('ev_shattered_pendulum');
      useGameStore.getState().inspectEvidence('ev_shattered_pendulum');
      useGameStore.getState().discoverFact('fact_clock_stopped_early');

      expect(useGameStore.getState().unlockedDeductionIds).toContain('ded_tampered_clock');

      const evaluation = useGameStore.getState().evaluateAccusation({
        culpritId: 'char_julian_knox',
        motiveId: 'mot_embezzlement_coverup',
        opportunityEventId: 'evt_study_assault',
        supportingEvidenceIds: [
          'ev_shattered_pendulum',
          'ev_embezzlement_ledger',
          'ev_stained_cufflink',
        ],
        contradictoryTestimonyIds: ['test_julian_alibi'],
        keyEventIds: ['evt_study_assault', 'evt_clock_tampering'],
        explanation:
          'Julian embezzled components, struck Arthur at 22:18, and moved the clock hands.',
      });

      expect(evaluation.isCorrect).toBe(true);
      expect(evaluation.grade).toBe('S');
      expect(evaluation.score).toBe(100);

      useProfileStore.getState().awardXp(600);
      expect(computeDetectiveRank(useProfileStore.getState().xp)).toBe('Inspector');

      useSettingsStore.getState().setVolume('music', 1.8);
      expect(useSettingsStore.getState().volumes.music).toBe(1);
    });

    it('gracefully falls back when backend is unreachable or offlineOnly is enabled', async () => {
      const offlineClient = new ParadoxApiClient({ offlineOnly: true });
      expect(await offlineClient.checkHealth()).toEqual({ online: false });

      const caps = await offlineClient.getCapabilities();
      expect(caps.offlineFallbackActive).toBe(true);
      expect(caps.aiAvailable).toBe(false);

      const dialogueReq = {
        caseId: 'ch01_clockmakers_chime',
        characterId: 'char_elena_rostova',
        characterProfile: {
          name: 'Elena Rostova',
          occupation: 'Estate Archivist',
          personality: 'Observant and cautious',
          speakingStyle: 'Concise literary cadence',
          emotionalState: 'nervous',
          trust: 55,
          stress: 45,
          cooperation: 70,
        },
        permittedFacts: [
          {
            factId: 'fact_clock_stopped_early',
            statement: 'I heard the study pendulum snap shortly after 22:15.',
            alreadyDisclosed: false,
          },
        ],
        interviewSummary: 'Opening inquiry.',
        playerQuestion: 'Did the clock chime at 22:45?',
        presentedEvidence: [],
        turnNumber: 1,
      };

      const res = await offlineClient.requestDialogue(dialogueReq);
      expect(DialogueResponseSchema.safeParse(res).success).toBe(true);
      expect(res.provider).toBe('rule_based');
      expect(res.fallback_used).toBe(true);
      expect(res.disclosed_fact_ids).toEqual(['fact_clock_stopped_early']);

      // Path traversal rejection on case packs
      expect(await offlineClient.fetchCasePack('../secret')).toBeNull();
      expect(
        buildOfflineDialogueResponse({ ...dialogueReq, permittedFacts: [] }).disclosed_fact_ids,
      ).toEqual([]);
    });
  });
});
