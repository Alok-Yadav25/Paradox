import type {
  AnimationCue,
  Character,
  CharacterKnowledge,
  DisclosureRule,
  EmotionalTone,
  Evidence,
  PrimaryEmotion,
  SuggestedExpression,
} from '../core/types';

export type CharacterAIState =
  | 'calm'
  | 'cooperative'
  | 'guarded'
  | 'defensive'
  | 'irritated'
  | 'nervous'
  | 'conflicted'
  | 'remorseful'
  | 'refusing';

export type InterrogationIntent =
  | 'open_question'
  | 'empathy_rapport'
  | 'timeline_alibi'
  | 'relationship_probe'
  | 'present_evidence'
  | 'challenge_contradiction'
  | 'pressure_confront'
  | 'clarify';

export interface CharacterRuntimeContext {
  trust: number;
  stress: number;
  cooperation: number;
  aiState: CharacterAIState;
  disclosedFactIds: string[];
  interviewCount: number;
  repeatedTopicCount: number;
  lastIntent?: InterrogationIntent;
}

export interface CharacterReactionInput {
  character: Character;
  knowledge?: CharacterKnowledge;
  context: CharacterRuntimeContext;
  intent: InterrogationIntent;
  questionText: string;
  presentedEvidence: Evidence[];
  exposedContradiction: boolean;
  unlockedDeductionsCount: number;
  totalDeductionsCount: number;
  revealedSecretForCharacter: boolean;
}

export interface CharacterReaction {
  nextState: CharacterAIState;
  primaryEmotion: PrimaryEmotion;
  emotionalTone: EmotionalTone;
  suggestedExpression: SuggestedExpression;
  animationCue: AnimationCue;
  trustDelta: number;
  stressDelta: number;
  cooperationDelta: number;
  newlyDisclosedRules: DisclosureRule[];
  refusalTriggered: boolean;
  stateReason: string;
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function clampDelta(value: number): number {
  return Math.max(-30, Math.min(30, Math.round(value)));
}

export class CharacterAIStateMachine {
  static createInitialContext(character: Character): CharacterRuntimeContext {
    return {
      trust: character.initialTrust,
      stress: character.stress,
      cooperation: character.cooperation,
      aiState: this.mapPrimaryEmotionToAIState(
        character.emotionalState.primary,
        character.initialTrust,
        character.stress,
      ),
      disclosedFactIds: [],
      interviewCount: 0,
      repeatedTopicCount: 0,
    };
  }

  static mapPrimaryEmotionToAIState(
    primary: PrimaryEmotion,
    trust: number,
    stress: number,
  ): CharacterAIState {
    if (stress >= 82 && trust < 25) return 'refusing';
    switch (primary) {
      case 'cooperative':
        return 'cooperative';
      case 'nervous':
        return 'nervous';
      case 'defensive':
        return 'defensive';
      case 'hostile':
        return 'irritated';
      case 'distressed':
        return 'conflicted';
      case 'calculating':
      case 'guarded':
        return 'guarded';
      case 'calm':
      default:
        return trust >= 65 ? 'cooperative' : 'calm';
    }
  }

  static evaluateReaction(input: CharacterReactionInput): CharacterReaction {
    const {
      character,
      knowledge,
      context,
      intent,
      presentedEvidence,
      exposedContradiction,
      unlockedDeductionsCount,
      totalDeductionsCount,
      revealedSecretForCharacter,
    } = input;

    let trustDelta = 0;
    let stressDelta = 0;
    let cooperationDelta = 0;

    // 1. Base intent utilities
    switch (intent) {
      case 'empathy_rapport':
        trustDelta += 9;
        stressDelta -= 6;
        cooperationDelta += 8;
        break;
      case 'clarify':
        trustDelta += 4;
        stressDelta -= 2;
        cooperationDelta += 4;
        break;
      case 'open_question':
        trustDelta += 3;
        stressDelta += 2;
        cooperationDelta += 3;
        break;
      case 'timeline_alibi':
        trustDelta -= 1;
        stressDelta += 6;
        cooperationDelta += 1;
        break;
      case 'relationship_probe':
        trustDelta -= 2;
        stressDelta += 7;
        cooperationDelta -= 1;
        break;
      case 'present_evidence':
        trustDelta -= 3;
        stressDelta += 10;
        cooperationDelta += presentedEvidence.length > 0 ? 3 : -2;
        break;
      case 'challenge_contradiction':
        trustDelta -= 7;
        stressDelta += 16;
        cooperationDelta -= 4;
        break;
      case 'pressure_confront':
        trustDelta -= 9;
        stressDelta += 18;
        cooperationDelta -= 7;
        break;
    }

    // 2. Evidence relevance & contradiction impact
    const relevantPresented = presentedEvidence.some(
      (ev) =>
        ev.relatedCharacterIds.includes(character.id) ||
        ev.inspectableDetails.some((d) =>
          d.revealsFactIds.some((fid) => character.knownFactIds.includes(fid)),
        ),
    );

    if (relevantPresented) {
      stressDelta += 8;
    }
    if (exposedContradiction) {
      stressDelta += 12;
      trustDelta -= 6;
    }
    if (revealedSecretForCharacter) {
      stressDelta += 10;
      cooperationDelta += 4;
    }

    // 3. Repeated questioning penalty
    const repeatedPenalty = context.lastIntent === intent ? context.repeatedTopicCount + 1 : 0;
    if (repeatedPenalty >= 2) {
      trustDelta -= 4;
      stressDelta += 5;
      cooperationDelta -= 5;
    }

    // 4. Case progression pressure
    const progressRatio =
      totalDeductionsCount > 0 ? unlockedDeductionsCount / totalDeductionsCount : 0;
    if (progressRatio >= 0.5) {
      stressDelta += 4;
    }

    trustDelta = clampDelta(trustDelta);
    stressDelta = clampDelta(stressDelta);
    cooperationDelta = clampDelta(cooperationDelta);

    const nextTrust = clamp(context.trust + trustDelta);
    const nextStress = clamp(context.stress + stressDelta);
    const nextCoop = clamp(context.cooperation + cooperationDelta);

    // 5. Utility-driven Section 9 AI state transition
    let nextState: CharacterAIState;
    let stateReason: string;

    const refusalTriggered =
      nextCoop <= 18 &&
      nextStress >= 82 &&
      (intent === 'pressure_confront' || repeatedPenalty >= 3);

    if (refusalTriggered) {
      nextState = 'refusing';
      stateReason = 'Cooperation collapsed under sustained confrontation.';
    } else if (exposedContradiction && nextStress >= 68) {
      nextState = nextTrust >= 50 ? 'remorseful' : 'conflicted';
      stateReason = 'Confronted with direct contradiction.';
    } else if (revealedSecretForCharacter && nextStress >= 60) {
      nextState = nextCoop >= 55 ? 'remorseful' : 'nervous';
      stateReason = 'Private secret exposed during questioning.';
    } else if (repeatedPenalty >= 2 && nextCoop < 45) {
      nextState = 'irritated';
      stateReason = 'Irritated by repetitive interrogation.';
    } else if (nextStress >= 72) {
      nextState = 'nervous';
      stateReason = 'High interrogation stress.';
    } else if (
      intent === 'challenge_contradiction' ||
      intent === 'pressure_confront' ||
      (relevantPresented && nextTrust < 45)
    ) {
      nextState = 'defensive';
      stateReason = 'Responding defensively to accusation pressure.';
    } else if (nextTrust >= 65 && nextCoop >= 62) {
      nextState = 'cooperative';
      stateReason = 'Trust threshold reached; willing to assist.';
    } else if (nextTrust >= 48 && nextStress < 45) {
      nextState = 'calm';
      stateReason = 'Measured composure.';
    } else {
      nextState = 'guarded';
      stateReason = 'Keeping answers cautious and measured.';
    }

    // 6. Evaluate newly unlocked disclosure rules (never disclose when refusing)
    const alreadyDisclosed = new Set(context.disclosedFactIds);
    const presentedIds = new Set(presentedEvidence.map((e) => e.id));
    const newlyDisclosedRules: DisclosureRule[] = [];

    if (!refusalTriggered && knowledge) {
      for (const rule of knowledge.disclosureRules) {
        if (alreadyDisclosed.has(rule.factId)) continue;
        const reqEv = rule.requiredEvidenceIds ?? [];
        const evSatisfied = reqEv.length === 0 || reqEv.every((id) => presentedIds.has(id));

        let triggered = false;
        switch (rule.conditionType) {
          case 'always':
            triggered = true;
            break;
          case 'trust_threshold':
            triggered = nextTrust >= (rule.minTrust ?? 0) && evSatisfied;
            break;
          case 'stress_threshold':
            triggered = nextStress >= (rule.minStress ?? 0) && evSatisfied;
            break;
          case 'evidence_presented':
            triggered = reqEv.length > 0 && reqEv.some((id) => presentedIds.has(id));
            break;
          case 'contradiction_exposed':
            triggered = exposedContradiction && (reqEv.length === 0 || evSatisfied);
            break;
        }

        if (triggered) {
          newlyDisclosedRules.push(rule);
        }
      }
    }

    const { primaryEmotion, emotionalTone, suggestedExpression, animationCue } =
      this.mapAIStateToPresentation(nextState, intent, relevantPresented);

    return {
      nextState,
      primaryEmotion,
      emotionalTone,
      suggestedExpression,
      animationCue,
      trustDelta,
      stressDelta,
      cooperationDelta,
      newlyDisclosedRules,
      refusalTriggered,
      stateReason,
    };
  }

  private static mapAIStateToPresentation(
    aiState: CharacterAIState,
    intent: InterrogationIntent,
    relevantPresented: boolean,
  ): {
    primaryEmotion: PrimaryEmotion;
    emotionalTone: EmotionalTone;
    suggestedExpression: SuggestedExpression;
    animationCue: AnimationCue;
  } {
    switch (aiState) {
      case 'cooperative':
        return {
          primaryEmotion: 'cooperative',
          emotionalTone: 'cooperative',
          suggestedExpression: 'relieved',
          animationCue: 'nod',
        };
      case 'calm':
        return {
          primaryEmotion: 'calm',
          emotionalTone: 'calm',
          suggestedExpression: 'neutral',
          animationCue: 'idle_breathe',
        };
      case 'guarded':
        return {
          primaryEmotion: 'guarded',
          emotionalTone: 'guarded',
          suggestedExpression: 'frown',
          animationCue: intent === 'timeline_alibi' ? 'glances_away' : 'idle_breathe',
        };
      case 'defensive':
        return {
          primaryEmotion: 'defensive',
          emotionalTone: 'defensive',
          suggestedExpression: 'clenched',
          animationCue: 'lean_back',
        };
      case 'irritated':
        return {
          primaryEmotion: 'hostile',
          emotionalTone: 'hostile',
          suggestedExpression: 'frown',
          animationCue: 'head_shake',
        };
      case 'nervous':
        return {
          primaryEmotion: 'nervous',
          emotionalTone: 'nervous',
          suggestedExpression: relevantPresented ? 'wide_eyed' : 'averted_gaze',
          animationCue: 'glances_away',
        };
      case 'conflicted':
        return {
          primaryEmotion: 'distressed',
          emotionalTone: 'evasive',
          suggestedExpression: 'trembling',
          animationCue: 'tense_posture',
        };
      case 'remorseful':
        return {
          primaryEmotion: 'distressed',
          emotionalTone: 'breaking',
          suggestedExpression: 'averted_gaze',
          animationCue: 'lean_forward',
        };
      case 'refusing':
        return {
          primaryEmotion: 'hostile',
          emotionalTone: 'hostile',
          suggestedExpression: 'clenched',
          animationCue: 'lean_back',
        };
    }
  }
}
