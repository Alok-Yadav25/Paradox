import { describe, expect, it } from 'vitest';
import sampleCaseRaw from '../../../shared/fixtures/sample_case.json';
import { CharacterAIStateMachine } from '../game/characters';
import { CaseSchema, parseCaseDefinition } from '../game/core/schemas';
import type { DifficultyLevel } from '../game/core/types';
import {
  buildCaseReconstruction,
  checkUnlockableDeductions,
  evaluateTimelineOrder,
  findAlibiConflicts,
  findMissingTimePeriods,
  scoreCaseAccusation,
} from '../game/deductions';
import {
  BackendDialogueProvider,
  getSuggestedQuestions,
  RuleBasedDialogueProvider,
} from '../game/dialogue';
import {
  computeProgressiveHint,
  getAvailableForensicPuzzles,
  getDiscoverableEvidenceForLocation,
} from '../game/evidence';
import {
  CAMPAIGN_CHAPTERS,
  CHAPTER_1_MIDNIGHT_CALLER,
  COLD_CASES,
  generateCaseAsync,
  generateDailyCase,
  generateInfiniteCase,
  generateMysteryCase,
  generateMysteryCaseWithReport,
} from '../game/generation';
import { solveCaseAutomated, validateCase } from '../game/validation';
import { ParadoxApiClient } from '../services/apiClient';

describe('PARADOX Mystery Engine, Solver, Character AI & Campaign Packs', () => {
  describe('Seed Determinism & Difficulty Scaling', () => {
    it('reproduces byte-identical cases for identical seeds and options', () => {
      const a = generateMysteryCase({
        seed: 'vesper-seed-42',
        difficulty: 'inspector',
        mode: 'procedural',
      });
      const b = generateMysteryCase({
        seed: 'vesper-seed-42',
        difficulty: 'inspector',
        mode: 'procedural',
      });
      expect(a).toEqual(b);
      expect(a.characters).toHaveLength(7);

      const standardCase = generateMysteryCase({ seed: 's1', difficulty: 'standard' });
      const detectiveCase = generateMysteryCase({ seed: 'd1', difficulty: 'detective' });
      const mastermindCase = generateMysteryCase({ seed: 'm1', difficulty: 'mastermind' });
      expect(standardCase.characters).toHaveLength(4);
      expect(detectiveCase.characters).toHaveLength(5);
      expect(mastermindCase.characters).toHaveLength(8);
    });

    it('generates consistent UTC daily cases and supports async generation fallback', async () => {
      const morning = generateDailyCase(new Date('2026-12-07T01:15:00Z'));
      const evening = generateDailyCase(new Date('2026-12-07T23:50:00Z'));
      const nextDay = generateDailyCase(new Date('2026-12-08T00:05:00Z'));

      expect(morning).toEqual(evening);
      expect(morning.caseId).not.toBe(nextDay.caseId);

      const asyncResult = await generateCaseAsync({
        seed: 'async-smoke',
        difficulty: 'detective',
      });
      expect(asyncResult.validation.valid).toBe(true);
      expect(asyncResult.solver.solvable).toBe(true);

      const inf = generateInfiniteCase('inf-99', 'mastermind', 'winter-silence');
      expect(inf.themePreset).toBe('winter-silence');
      expect(validateCase(inf).valid).toBe(true);
    });
  });

  describe('Campaign Chapters I–VI & Cold Cases', () => {
    it('validates all 6 campaign chapters and 2 cold cases via schema & automated solver', () => {
      expect(CAMPAIGN_CHAPTERS).toHaveLength(6);
      expect(COLD_CASES).toHaveLength(2);
      expect(CHAPTER_1_MIDNIGHT_CALLER.title).toBe('Chapter I — The Midnight Caller');

      for (const caseDef of [...CAMPAIGN_CHAPTERS, ...COLD_CASES]) {
        expect(CaseSchema.safeParse(caseDef).success).toBe(true);
        const validation = validateCase(caseDef);
        const solver = solveCaseAutomated(caseDef);
        expect(validation.valid).toBe(true);
        expect(solver.solvable).toBe(true);
        expect(solver.uniqueCulpritId).toBe(caseDef.culpritId);
      }

      const sampleCase = parseCaseDefinition(sampleCaseRaw);
      const sampleSolver = solveCaseAutomated(sampleCase);
      expect(sampleSolver.solvable).toBe(true);
      expect(sampleSolver.uniqueCulpritId).toBe('char_julian_knox');
    });
  });

  describe('Case Validator & Automated Solver Negative Checks', () => {
    it('rejects circular evidence dependencies, misleading proof items, and false contradictions', () => {
      const brokenCircular = structuredClone(CHAPTER_1_MIDNIGHT_CALLER);
      brokenCircular.evidence[0]!.discoveryCondition = {
        type: 'inspect',
        requiredEvidenceIds: ['ev_stained_cufflink'],
      };
      const cufflink = brokenCircular.evidence.find((e) => e.id === 'ev_stained_cufflink')!;
      cufflink.discoveryCondition = {
        type: 'inspect',
        requiredEvidenceIds: ['ev_shattered_pendulum'],
      };
      const circularValidation = validateCase(brokenCircular);
      expect(circularValidation.valid).toBe(false);
      expect(circularValidation.errors.some((e) => e.code === 'CASE_UNSOLVABLE')).toBe(true);

      const brokenMisleading = structuredClone(CHAPTER_1_MIDNIGHT_CALLER);
      brokenMisleading.proofConditions.requiredEvidenceIds.push('ev_muddy_bootprint');
      const misleadingValidation = validateCase(brokenMisleading);
      expect(misleadingValidation.valid).toBe(false);
      expect(misleadingValidation.errors.some((e) => e.code === 'MISLEADING_IN_PROOF')).toBe(true);

      const brokenTestimony = structuredClone(CHAPTER_1_MIDNIGHT_CALLER);
      brokenTestimony.proofConditions.requiredContradictoryTestimonyIds = ['test_elena_chime'];
      const testimonyValidation = validateCase(brokenTestimony);
      expect(testimonyValidation.valid).toBe(false);
      expect(
        testimonyValidation.errors.some(
          (e) => e.code === 'TRUTHFUL_TESTIMONY_MARKED_CONTRADICTION',
        ),
      ).toBe(true);
    });
  });

  describe('Progressive Hints, Forensic Helpers & Character AI / Dialogue', () => {
    it('computes 5-tier progressive hints without leaking hidden culprit', () => {
      const c = CHAPTER_1_MIDNIGHT_CALLER;
      const progress = {
        currentLocationId: 'loc_study',
        discoveredEvidenceIds: ['ev_shattered_pendulum'],
        inspectedEvidenceIds: [],
        solvedForensicIds: [],
        discoveredFactIds: [],
        unlockedLocationIds: ['loc_study', 'loc_workshop'],
        unlockedDeductionIds: [],
        characterStates: {},
      };

      const discoverableInStudy = getDiscoverableEvidenceForLocation(c, 'loc_study', progress);
      expect(discoverableInStudy.map((e) => e.id)).toEqual(['ev_brass_key']);
      expect(getAvailableForensicPuzzles(c, progress).map((e) => e.id)).toEqual([
        'ev_shattered_pendulum',
      ]);

      for (const tier of [1, 2, 3, 4, 5] as const) {
        const hint = computeProgressiveHint(c, progress, tier);
        expect(hint.tier).toBe(tier);
        expect(hint.message.length).toBeGreaterThan(15);
        expect(hint.message.toLowerCase()).not.toContain('culprit is julian');
      }
    });

    it('transitions CharacterAIStateMachine states and enforces dialogue knowledge allowlists', async () => {
      const c = CHAPTER_1_MIDNIGHT_CALLER;
      const julian = c.characters.find((ch) => ch.id === 'char_julian_knox')!;
      const initialCtx = CharacterAIStateMachine.createInitialContext(julian);
      expect(initialCtx.aiState).toBe('guarded');

      const reaction = CharacterAIStateMachine.evaluateReaction({
        character: julian,
        knowledge: c.characterKnowledge.find((ck) => ck.characterId === julian.id),
        context: initialCtx,
        intent: 'challenge_contradiction',
        questionText: 'Your 22:45 chime alibi is impossible.',
        presentedEvidence: c.evidence.filter((e) => e.id === 'ev_shattered_pendulum'),
        exposedContradiction: true,
        unlockedDeductionsCount: 1,
        totalDeductionsCount: 2,
        revealedSecretForCharacter: false,
      });
      expect(['conflicted', 'remorseful', 'defensive', 'nervous']).toContain(reaction.nextState);
      expect(reaction.stressDelta).toBeGreaterThan(0);

      // Extreme pressure triggers refusal and blocks disclosures
      const refusalReaction = CharacterAIStateMachine.evaluateReaction({
        character: julian,
        knowledge: c.characterKnowledge.find((ck) => ck.characterId === julian.id),
        context: {
          ...initialCtx,
          cooperation: 10,
          stress: 85,
          repeatedTopicCount: 3,
          lastIntent: 'pressure_confront',
        },
        intent: 'pressure_confront',
        questionText: 'Confess now.',
        presentedEvidence: [],
        exposedContradiction: false,
        unlockedDeductionsCount: 0,
        totalDeductionsCount: 2,
        revealedSecretForCharacter: false,
      });
      expect(refusalReaction.refusalTriggered).toBe(true);
      expect(refusalReaction.nextState).toBe('refusing');
      expect(refusalReaction.newlyDisclosedRules).toEqual([]);

      // RuleBasedDialogueProvider strictly enforces allowlist
      const provider = new RuleBasedDialogueProvider();
      const suggested = getSuggestedQuestions(c, julian.id, ['ev_embezzlement_ledger'], []);
      expect(suggested.length).toBeGreaterThanOrEqual(4);

      const reply = await provider.respond({
        caseDef: c,
        character: julian,
        characterState: initialCtx,
        playerQuestion: 'Explain these UV markings in the workshop ledger.',
        intent: 'present_evidence',
        presentedEvidenceIds: ['ev_embezzlement_ledger'],
        discoveredFactIds: [],
        interviewHistory: [],
        turnNumber: 1,
      });
      expect(reply.provider).toBe('rule_based');
      expect(reply.disclosed_fact_ids).toContain('fact_uv_ledger_forgeries');
      for (const factId of reply.disclosed_fact_ids) {
        expect(julian.knownFactIds).toContain(factId);
      }

      // BackendDialogueProvider strips unauthorized facts if mocked backend hallucinates
      const mockClient = {
        requestDialogue: async () => ({
          dialogue_text: 'Mocked response',
          disclosed_fact_ids: ['fact_unauthorized_hallucination', 'fact_uv_ledger_forgeries'],
          emotional_tone: 'defensive' as const,
          suggested_expression: 'frown' as const,
          animation_cue: 'lean_back' as const,
          trust_delta: -2,
          stress_delta: 6,
          cooperation_delta: 0,
          provider: 'groq' as const,
          fallback_used: false,
        }),
      } as unknown as ParadoxApiClient;

      const backendProvider = new BackendDialogueProvider(mockClient);
      const filtered = await backendProvider.respond({
        caseDef: c,
        character: julian,
        characterState: initialCtx,
        playerQuestion: 'Explain the ledger.',
        intent: 'present_evidence',
        presentedEvidenceIds: ['ev_embezzlement_ledger'],
        discoveredFactIds: [],
        interviewHistory: [],
        turnNumber: 1,
      });
      expect(filtered.disclosed_fact_ids).toEqual(['fact_uv_ledger_forgeries']);
      expect(filtered.rejected_fact_ids).toContain('fact_unauthorized_hallucination');
    });
  });

  describe('Timeline Reconstruction, Deductions & Multi-Ending Reconstruction', () => {
    it('evaluates timeline ordering, alibi conflicts, deductions, and spoiler-free summaries', () => {
      const c = CHAPTER_1_MIDNIGHT_CALLER;
      const orderedIds = c.canonicalTimeline.map((e) => e.id);
      const validTimeline = evaluateTimelineOrder(c, orderedIds, ['ev_shattered_pendulum']);
      expect(validTimeline.isOrdered).toBe(true);
      expect(validTimeline.accuracyScore).toBe(100);
      expect(validTimeline.alibiConflicts).toHaveLength(1);

      const reversed = [...orderedIds].reverse();
      const invalidTimeline = evaluateTimelineOrder(c, reversed, []);
      expect(invalidTimeline.isOrdered).toBe(false);
      expect(invalidTimeline.misplacedEventIds.length).toBeGreaterThan(0);

      const gaps = findMissingTimePeriods(c, ['evt_marcus_exit', 'evt_body_found']);
      expect(gaps).toHaveLength(1);
      expect(gaps[0]!.gapMinutes).toBe(60);

      expect(findAlibiConflicts(c, ['ev_stained_cufflink'])).toHaveLength(1);

      const dedCheck = checkUnlockableDeductions(
        c,
        ['ev_shattered_pendulum'],
        ['fact_clock_tampering', 'fact_clock_stopped_early', 'fact_switchboard_hiss'],
        [],
      );
      expect(dedCheck.unlockedIds).toEqual(['ded_tampered_clock']);

      const evalSolved = scoreCaseAccusation(c, {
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
        explanation: 'Julian faked the 22:45 chime and caller relay after the 22:18 attack.',
      });
      expect(evalSolved.isCorrect).toBe(true);
      expect(evalSolved.grade).toBe('S');

      const recon = buildCaseReconstruction(c, evalSolved);
      expect(recon.endingType).toBe('triumph');
      expect(recon.beats).toHaveLength(c.canonicalTimeline.length);
      expect(recon.shareableSummary).not.toContain('Julian Knox');
    });
  });

  describe('1,000-Case Procedural Validation & Solver Property Test', () => {
    it('generates 1,000 valid, uniquely solvable cases across all 4 difficulties with zero failures', () => {
      const difficulties: DifficultyLevel[] = ['standard', 'detective', 'inspector', 'mastermind'];
      let failures = 0;

      for (let i = 0; i < 1000; i += 1) {
        const difficulty = difficulties[i % difficulties.length]!;
        const result = generateMysteryCaseWithReport({
          seed: `prop-case-${i}-${difficulty}`,
          difficulty,
          mode: 'procedural',
        });

        if (
          !result.validation.valid ||
          !result.solver.solvable ||
          result.solver.uniqueCulpritId !== result.caseDef.culpritId
        ) {
          failures += 1;
        }
      }

      expect(failures).toBe(0);
    }, 30_000);
  });
});
