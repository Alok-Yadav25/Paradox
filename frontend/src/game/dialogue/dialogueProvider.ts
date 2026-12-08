import { apiClient, type ParadoxApiClient } from '../../services/apiClient';
import {
  CharacterAIStateMachine,
  type CharacterRuntimeContext,
  type InterrogationIntent,
} from '../characters/characterStateMachine';
import type {
  Character,
  DialogueEntry,
  DialogueRequest,
  DialogueResponse,
  Evidence,
  GroundTruth,
  PermittedFact,
} from '../core/types';

export interface DialogueTurnContext {
  caseDef: GroundTruth;
  character: Character;
  characterState: CharacterRuntimeContext;
  playerQuestion: string;
  intent: InterrogationIntent;
  presentedEvidenceIds: string[];
  discoveredFactIds: string[];
  interviewHistory: DialogueEntry[];
  turnNumber: number;
  sessionId?: string;
}

export interface SuggestedQuestion {
  id: string;
  label: string;
  question: string;
  intent: InterrogationIntent;
  topic: 'events' | 'relationships' | 'alibi' | 'clarify';
  relatedEvidenceId?: string;
}

export interface IDialogueProvider {
  readonly mode: 'offline' | 'backend';
  respond(ctx: DialogueTurnContext): Promise<DialogueResponse>;
}

export function getSuggestedQuestions(
  caseDef: GroundTruth,
  characterId: string,
  discoveredEvidenceIds: string[],
  disclosedFactIds: string[],
): SuggestedQuestion[] {
  const char = caseDef.characters.find((c) => c.id === characterId);
  if (!char) return [];

  const questions: SuggestedQuestion[] = [
    {
      id: `sq_alibi_${characterId}`,
      label: 'Verify Alibi & Timeline',
      question: `Walk me through your exact movements around ${caseDef.incident.occurredAt}, ${char.name}.`,
      intent: 'timeline_alibi',
      topic: 'alibi',
    },
    {
      id: `sq_rel_${characterId}`,
      label: `Relationship with ${caseDef.victim.name}`,
      question: `What was the real state of your relationship with ${caseDef.victim.name} prior to tonight?`,
      intent: 'relationship_probe',
      topic: 'relationships',
    },
    {
      id: `sq_rapport_${characterId}`,
      label: 'Build Rapport',
      question: `I know tonight has been overwhelming. What detail struck you as out of place?`,
      intent: 'empathy_rapport',
      topic: 'events',
    },
    {
      id: `sq_clarify_${characterId}`,
      label: 'Clarify Public Statement',
      question: `Can you clarify your earlier account regarding "${char.publicTestimony.slice(0, 56)}..."?`,
      intent: 'clarify',
      topic: 'clarify',
    },
  ];

  // Contextual evidence confrontation questions for discovered items
  const discoveredSet = new Set(discoveredEvidenceIds);
  const relevantEvidence = caseDef.evidence.filter(
    (ev) =>
      discoveredSet.has(ev.id) &&
      (ev.relatedCharacterIds.includes(characterId) ||
        ev.inspectableDetails.some((d) =>
          d.revealsFactIds.some(
            (fid) => char.knownFactIds.includes(fid) && !disclosedFactIds.includes(fid),
          ),
        )),
  );

  for (const ev of relevantEvidence.slice(0, 2)) {
    const contradictsChar = caseDef.testimonies.some(
      (t) =>
        t.characterId === characterId &&
        !t.isTruthful &&
        t.contradictedByEvidenceIds.includes(ev.id),
    );
    questions.push({
      id: `sq_ev_${characterId}_${ev.id}`,
      label: contradictsChar ? `Challenge with ${ev.name}` : `Ask about ${ev.name}`,
      question: contradictsChar
        ? `How do you reconcile your alibi with ${ev.name}?`
        : `What do you know about ${ev.name} found at ${caseDef.locations.find((l) => l.id === ev.locationId)?.name ?? 'the scene'}?`,
      intent: contradictsChar ? 'challenge_contradiction' : 'present_evidence',
      topic: contradictsChar ? 'alibi' : 'events',
      relatedEvidenceId: ev.id,
    });
  }

  return questions;
}

function summarizeRecentHistory(entries: DialogueEntry[], characterId: string): string {
  const recent = entries.filter((e) => e.characterId === characterId).slice(-4);
  if (recent.length === 0) return 'Opening of interview.';
  return recent
    .map((entry) => `${entry.speaker === 'player' ? 'Detective' : 'Subject'}: ${entry.text}`)
    .join(' | ')
    .slice(0, 1200);
}

function resolvePresentedEvidence(caseDef: GroundTruth, ids: string[]): Evidence[] {
  const map = new Map(caseDef.evidence.map((e) => [e.id, e]));
  return ids.map((id) => map.get(id)).filter((e): e is Evidence => e !== undefined);
}

function checkContradictionExposed(
  caseDef: GroundTruth,
  characterId: string,
  presentedEvidence: Evidence[],
  intent: InterrogationIntent,
): boolean {
  const presentedIds = new Set(presentedEvidence.map((e) => e.id));
  const hasContradictingEv = caseDef.testimonies.some(
    (t) =>
      t.characterId === characterId &&
      !t.isTruthful &&
      t.contradictedByEvidenceIds.some((evId) => presentedIds.has(evId)),
  );
  return (
    hasContradictingEv &&
    (intent === 'challenge_contradiction' ||
      intent === 'present_evidence' ||
      intent === 'pressure_confront')
  );
}

function buildPermittedFacts(
  caseDef: GroundTruth,
  ctx: DialogueTurnContext,
  presentedEvidence: Evidence[],
): PermittedFact[] {
  const knowledge = caseDef.characterKnowledge.find((ck) => ck.characterId === ctx.character.id);
  if (!knowledge) return [];

  const allowSet = new Set(knowledge.knownFactIds);
  const disclosedSet = new Set(ctx.characterState.disclosedFactIds);
  const presentedSet = new Set(presentedEvidence.map((e) => e.id));

  return knowledge.disclosureRules
    .filter((rule) => allowSet.has(rule.factId))
    .filter((rule) => {
      const reqEv = rule.requiredEvidenceIds ?? [];
      if (rule.conditionType === 'evidence_presented') {
        return reqEv.some((id) => presentedSet.has(id));
      }
      if (rule.conditionType === 'trust_threshold') {
        return ctx.characterState.trust + 12 >= (rule.minTrust ?? 0);
      }
      if (rule.conditionType === 'stress_threshold') {
        return ctx.characterState.stress + 20 >= (rule.minStress ?? 0);
      }
      return true;
    })
    .map((rule) => ({
      factId: rule.factId,
      statement: rule.statement,
      alreadyDisclosed: disclosedSet.has(rule.factId),
      minTrust: rule.minTrust,
      minStress: rule.minStress,
      requiredEvidenceIds: rule.requiredEvidenceIds,
    }));
}

export class RuleBasedDialogueProvider implements IDialogueProvider {
  readonly mode = 'offline' as const;

  async respond(ctx: DialogueTurnContext): Promise<DialogueResponse> {
    const { caseDef, character, characterState, playerQuestion, intent } = ctx;
    const knowledge = caseDef.characterKnowledge.find((ck) => ck.characterId === character.id);
    const presentedEvidence = resolvePresentedEvidence(caseDef, ctx.presentedEvidenceIds);
    const exposedContradiction = checkContradictionExposed(
      caseDef,
      character.id,
      presentedEvidence,
      intent,
    );

    const revealedSecret = caseDef.innocentSecrets.some(
      (sec) =>
        sec.characterId === character.id &&
        sec.relatedEvidenceIds.some((evId) => ctx.presentedEvidenceIds.includes(evId)),
    );

    const reaction = CharacterAIStateMachine.evaluateReaction({
      character,
      knowledge,
      context: characterState,
      intent,
      questionText: playerQuestion,
      presentedEvidence,
      exposedContradiction,
      unlockedDeductionsCount: 0,
      totalDeductionsCount: caseDef.decisiveDeductions.length,
      revealedSecretForCharacter: revealedSecret,
    });

    const allowlist = new Set(knowledge?.knownFactIds ?? character.knownFactIds);
    const disclosedFactIds = reaction.newlyDisclosedRules
      .map((r) => r.factId)
      .filter((fid) => allowlist.has(fid));

    const dialogueText = this.composeDialogueText(
      caseDef,
      character,
      playerQuestion,
      intent,
      presentedEvidence,
      exposedContradiction,
      reaction.refusalTriggered,
      reaction.newlyDisclosedRules.map((r) => r.statement),
    );

    return {
      dialogue_text: dialogueText,
      disclosed_fact_ids: disclosedFactIds,
      emotional_tone: reaction.emotionalTone,
      suggested_expression: reaction.suggestedExpression,
      animation_cue: reaction.animationCue,
      trust_delta: reaction.trustDelta,
      stress_delta: reaction.stressDelta,
      cooperation_delta: reaction.cooperationDelta,
      provider: 'rule_based',
      fallback_used: false,
    };
  }

  private composeDialogueText(
    caseDef: GroundTruth,
    character: Character,
    question: string,
    intent: InterrogationIntent,
    presentedEvidence: Evidence[],
    exposedContradiction: boolean,
    refusalTriggered: boolean,
    disclosedStatements: string[],
  ): string {
    if (refusalTriggered) {
      return `Enough, Detective. Until you extend basic courtesy—or present real charges—I am saying nothing more.`;
    }

    if (disclosedStatements.length > 0) {
      if (exposedContradiction) {
        return `Wait—listen to me carefully. ${disclosedStatements.join(' ')}`;
      }
      return disclosedStatements.join(' ');
    }

    const lowerQ = question.toLowerCase();

    if (presentedEvidence.length > 0) {
      const item = presentedEvidence[0]!;
      const innocentSecret = caseDef.innocentSecrets.find(
        (s) => s.characterId === character.id && s.relatedEvidenceIds.includes(item.id),
      );
      if (innocentSecret) {
        return `Alright, you caught me—${innocentSecret.summary} I kept quiet because ${innocentSecret.reasonForHiding.toLowerCase()}, not because I had anything to do with ${caseDef.victim.name}'s death.`;
      }
      if (exposedContradiction) {
        return `That ${item.name} proves nothing conclusive about the exact minute! Perhaps I misremembered the chime in the rain.`;
      }
      return `I recognize ${item.name} from ${caseDef.locations.find((l) => l.id === item.locationId)?.name ?? 'the estate'}, though I cannot explain how it relates to my statement.`;
    }

    if (
      intent === 'relationship_probe' ||
      lowerQ.includes('relationship') ||
      lowerQ.includes('feel')
    ) {
      const rel = caseDef.relationships.find(
        (r) => r.fromCharacterId === character.id || r.toCharacterId === character.id,
      );
      if (rel) {
        return rel.isPublic
          ? `${rel.description} Whatever tensions existed were strictly professional.`
          : `Our dealings were private, Detective—${rel.description.toLowerCase()}, yet that hardly makes me a killer.`;
      }
    }

    if (
      intent === 'timeline_alibi' ||
      lowerQ.includes('where') ||
      lowerQ.includes('time') ||
      lowerQ.includes('alibi')
    ) {
      return character.publicTestimony;
    }

    if (intent === 'empathy_rapport') {
      return `I appreciate the measured tone, Detective. As ${character.occupation}, my only concern is ensuring the facts around ${caseDef.victim.name} are not twisted.`;
    }

    return `${character.publicTestimony} Ask something concrete if you expect more.`;
  }
}

export class BackendDialogueProvider implements IDialogueProvider {
  readonly mode = 'backend' as const;
  private readonly fallbackProvider = new RuleBasedDialogueProvider();
  private readonly client: ParadoxApiClient;

  constructor(client: ParadoxApiClient = apiClient) {
    this.client = client;
  }

  async respond(ctx: DialogueTurnContext): Promise<DialogueResponse> {
    const presentedEvidence = resolvePresentedEvidence(ctx.caseDef, ctx.presentedEvidenceIds);
    const permittedFacts = buildPermittedFacts(ctx.caseDef, ctx, presentedEvidence);
    const allowlist = new Set(permittedFacts.map((f) => f.factId));

    const requestPayload: DialogueRequest = {
      caseId: ctx.caseDef.caseId,
      sessionId: ctx.sessionId,
      characterId: ctx.character.id,
      characterProfile: {
        name: ctx.character.name,
        occupation: ctx.character.occupation,
        personality: ctx.character.personality,
        speakingStyle: ctx.character.speakingStyle,
        emotionalState: ctx.characterState.aiState,
        trust: ctx.characterState.trust,
        stress: ctx.characterState.stress,
        cooperation: ctx.characterState.cooperation,
        voicePitch: ctx.character.voicePitch,
      },
      permittedFacts,
      interviewSummary: summarizeRecentHistory(ctx.interviewHistory, ctx.character.id),
      playerQuestion: ctx.playerQuestion.slice(0, 600),
      presentedEvidence: presentedEvidence.map((ev) => ({
        id: ev.id,
        name: ev.name,
        category: ev.category,
        summary: ev.description.slice(0, 300),
      })),
      turnNumber: Math.max(1, ctx.turnNumber),
    };

    const response = await this.client.requestDialogue(requestPayload);

    // If backend fell back or returned unpermitted facts, strictly filter / fallback locally
    const verifiedFacts = response.disclosed_fact_ids.filter((id) => allowlist.has(id));
    const rejectedFacts = response.disclosed_fact_ids.filter((id) => !allowlist.has(id));

    if (response.fallback_used && response.provider === 'rule_based') {
      const localRes = await this.fallbackProvider.respond(ctx);
      return {
        ...localRes,
        fallback_used: true,
        warnings: [...(response.warnings ?? []), 'Offline dialogue is active for this turn.'],
      };
    }

    return {
      ...response,
      disclosed_fact_ids: verifiedFacts,
      rejected_fact_ids: [...(response.rejected_fact_ids ?? []), ...rejectedFacts],
    };
  }
}

export function createDialogueProvider(aiEnhancementEnabled: boolean): IDialogueProvider {
  return aiEnhancementEnabled ? new BackendDialogueProvider() : new RuleBasedDialogueProvider();
}
