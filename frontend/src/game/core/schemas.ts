import { z } from 'zod';
import type {
  AccusationSubmission,
  CaseValidationResult,
  DialogueResponse,
  EvaluationResult,
  GroundTruth,
  SaveExportBundle,
  SaveGameFile,
} from './types';

const Vec3Schema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number(),
});

const IncidentSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  incidentType: z.enum([
    'homicide',
    'poisoning',
    'theft',
    'sabotage',
    'disappearance',
    'espionage',
  ]),
  occurredAt: z.string().min(1),
  locationId: z.string().min(1),
  discoveryTime: z.string().min(1),
  weather: z.string().optional(),
  atmosphereTags: z.array(z.string()).optional(),
});

const VictimSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  age: z.number().int().min(1).max(120),
  occupation: z.string().min(1),
  background: z.string().min(1),
  causeOfDeath: z.string().min(1),
  timeOfDeathWindow: z.object({
    earliest: z.string().min(1),
    latest: z.string().min(1),
  }),
  lastSeenLocationId: z.string().min(1),
  lastSeenAt: z.string().min(1),
});

const MotiveSchema = z.object({
  id: z.string().min(1),
  category: z.enum([
    'financial',
    'blackmail',
    'revenge',
    'coverup',
    'inheritance',
    'professional',
    'ideological',
  ]),
  summary: z.string().min(1),
  detailedReasoning: z.string().min(1),
  targetCharacterId: z.string().min(1),
  supportingFactIds: z.array(z.string()),
  relatedEvidenceIds: z.array(z.string()),
});

const OpportunitySchema = z.object({
  id: z.string().min(1),
  eventId: z.string().min(1),
  locationId: z.string().min(1),
  windowStart: z.string().min(1),
  windowEnd: z.string().min(1),
  mechanism: z.string().min(1),
  accessMethod: z.string().min(1),
  alibiWeakness: z.string().min(1),
  corroboratingEvidenceIds: z.array(z.string()),
});

const CharacterSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  age: z.number().int().min(14).max(120),
  occupation: z.string().min(1),
  background: z.string().min(1),
  personality: z.string().min(1),
  speakingStyle: z.string().min(1),
  emotionalState: z.object({
    primary: z.enum([
      'calm',
      'guarded',
      'nervous',
      'defensive',
      'distressed',
      'cooperative',
      'hostile',
      'calculating',
    ]),
    intensity: z.number().min(0).max(100),
    composure: z.number().min(0).max(100),
  }),
  initialTrust: z.number().min(0).max(100),
  stress: z.number().min(0).max(100),
  cooperation: z.number().min(0).max(100),
  publicTestimony: z.string().min(1),
  knownFactIds: z.array(z.string()),
  hiddenSecretIds: z.array(z.string()),
  outfitPalette: z.object({
    primary: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    secondary: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  }),
  voicePitch: z.number().min(0.5).max(2.0),
  isSuspect: z.boolean().optional(),
});

const TimelineEventSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string().min(1),
  orderIndex: z.number().int().min(0),
  title: z.string().min(1),
  description: z.string().min(1),
  locationId: z.string().min(1),
  participantIds: z.array(z.string()),
  isKeyEvent: z.boolean(),
  visibility: z.enum(['public', 'discoverable', 'hidden']),
});

const LocationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  zone: z.string().min(1),
  scenePreset: z.string().optional(),
  connectedLocationIds: z.array(z.string()),
  unlockedByDefault: z.boolean(),
  unlockCondition: z
    .object({
      requiredEvidenceIds: z.array(z.string()).optional(),
      requiredFactIds: z.array(z.string()).optional(),
    })
    .optional(),
  ambientProfile: z.string().optional(),
  hotspotCoords: Vec3Schema.optional(),
});

const RelationshipSchema = z.object({
  id: z.string().min(1),
  fromCharacterId: z.string().min(1),
  toCharacterId: z.string().min(1),
  type: z.string().min(1),
  description: z.string().min(1),
  tensionLevel: z.number().min(0).max(100),
  isPublic: z.boolean(),
});

const DisclosureRuleSchema = z.object({
  factId: z.string().min(1),
  statement: z.string().min(1),
  conditionType: z.enum([
    'always',
    'trust_threshold',
    'stress_threshold',
    'evidence_presented',
    'contradiction_exposed',
  ]),
  requiredEvidenceIds: z.array(z.string()).optional(),
  requiredFactIds: z.array(z.string()).optional(),
  minTrust: z.number().min(0).max(100).optional(),
  minStress: z.number().min(0).max(100).optional(),
  contradictsTestimonyId: z.string().optional(),
  hintText: z.string().optional(),
});

const CharacterKnowledgeSchema = z.object({
  characterId: z.string().min(1),
  knownFactIds: z.array(z.string()),
  witnessedEventIds: z.array(z.string()),
  suspectedCharacterIds: z.array(z.string()).optional(),
  disclosureRules: z.array(DisclosureRuleSchema),
});

const InspectableDetailSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  detailText: z.string().min(1),
  revealsFactIds: z.array(z.string()),
  hotspotOffset: Vec3Schema.optional(),
});

const EvidenceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.enum([
    'physical',
    'document',
    'digital',
    'forensic',
    'biological',
    'audio',
    'financial',
    'personal',
  ]),
  description: z.string().min(1),
  locationId: z.string().min(1),
  discoveryCondition: z.object({
    type: z.enum(['default', 'inspect', 'forensic', 'testimony', 'unlock']),
    requiredEvidenceIds: z.array(z.string()).optional(),
    requiredFactIds: z.array(z.string()).optional(),
    hotspotId: z.string().optional(),
  }),
  inspectableDetails: z.array(InspectableDetailSchema),
  forensicPuzzleType: z.enum([
    'none',
    'uv_scan',
    'fingerprint',
    'cipher',
    'audio_spectrum',
    'timeline_align',
    'chemical_trace',
    'document_compare',
  ]),
  forensicFindings: z.string(),
  relatedEventIds: z.array(z.string()),
  relatedCharacterIds: z.array(z.string()),
  provenance: z.string().min(1),
  relatedDeductionIds: z.array(z.string()),
  isMisleading: z.boolean(),
  misleadingExplanation: z.string().nullable(),
});

const TestimonySchema = z.object({
  id: z.string().min(1),
  characterId: z.string().min(1),
  statement: z.string().min(1),
  claimedTimelineEventIds: z.array(z.string()),
  claimedLocationId: z.string().min(1),
  claimedTimeWindow: z.object({
    start: z.string().min(1),
    end: z.string().min(1),
  }),
  isTruthful: z.boolean(),
  contradictionIds: z.array(z.string()),
  contradictedByEvidenceIds: z.array(z.string()),
  topicTags: z.array(z.string()).optional(),
});

const InnocentSecretSchema = z.object({
  id: z.string().min(1),
  characterId: z.string().min(1),
  summary: z.string().min(1),
  reasonForHiding: z.string().min(1),
  relatedEvidenceIds: z.array(z.string()),
  relatedFactIds: z.array(z.string()),
  isRedHerring: z.boolean(),
});

const DecisiveDeductionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  conclusion: z.string().min(1),
  requiredEvidenceIds: z.array(z.string()),
  requiredTestimonyIds: z.array(z.string()),
  requiredFactIds: z.array(z.string()),
  disprovesCharacterIds: z.array(z.string()),
  implicatesCharacterId: z.string().nullable(),
  points: z.number().min(0),
});

const ProofConditionsSchema = z.object({
  requiredCulpritId: z.string().min(1),
  requiredMotiveId: z.string().min(1),
  requiredOpportunityEventId: z.string().min(1),
  minimumSupportingEvidenceCount: z.number().int().min(1),
  requiredEvidenceIds: z.array(z.string()),
  requiredContradictoryTestimonyIds: z.array(z.string()),
  requiredKeyEventIds: z.array(z.string()),
  minimumDeductionScore: z.number().min(0).max(100),
});

export const GraphNodeSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    'Character',
    'Evidence',
    'Location',
    'Event',
    'Motive',
    'Testimony',
    'Relationship',
    'Deduction',
  ]),
  label: z.string().min(1),
  refId: z.string().min(1),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const GraphEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  type: z.enum([
    'KNOWS',
    'WAS_PRESENT_AT',
    'CONTRADICTS',
    'SUPPORTS',
    'BELONGS_TO',
    'RELATED_TO',
    'OCCURRED_BEFORE',
    'CONFIRMS',
    'RULES_OUT',
  ]),
  weight: z.number().min(0).max(1).optional(),
  label: z.string().optional(),
  isHidden: z.boolean().optional(),
});

export const KnowledgeGraphSchema = z.object({
  nodes: z.array(GraphNodeSchema),
  edges: z.array(GraphEdgeSchema),
});

export const CaseSchema = z.object({
  caseId: z.string().regex(/^[a-z0-9][a-z0-9_-]{2,63}$/),
  seed: z.union([z.string(), z.number()]),
  generatorVersion: z.string().min(1),
  schemaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  chapter: z.number().int().min(1),
  mode: z.enum(['story', 'procedural', 'daily', 'custom']),
  difficulty: z.enum(['standard', 'detective', 'inspector', 'mastermind']),
  title: z.string().min(1).max(160),
  subtitle: z.string().max(240).optional(),
  synopsis: z.string().max(2000).optional(),
  themePreset: z
    .enum(['midnight-noir', 'crimson-incident', 'winter-silence', 'archive', 'high-contrast'])
    .optional(),
  incident: IncidentSchema,
  victim: VictimSchema,
  culpritId: z.string().min(1),
  motive: MotiveSchema,
  opportunity: OpportunitySchema,
  characters: z.array(CharacterSchema).min(2),
  canonicalTimeline: z.array(TimelineEventSchema).min(1),
  locations: z.array(LocationSchema).min(1),
  relationships: z.array(RelationshipSchema),
  characterKnowledge: z.array(CharacterKnowledgeSchema),
  evidence: z.array(EvidenceSchema).min(1),
  testimonies: z.array(TestimonySchema),
  innocentSecrets: z.array(InnocentSecretSchema),
  decisiveDeductions: z.array(DecisiveDeductionSchema).min(1),
  proofConditions: ProofConditionsSchema,
  knowledgeGraph: KnowledgeGraphSchema,
});

export const DialogueResponseSchema = z.object({
  dialogue_text: z.string().min(1).max(1500),
  disclosed_fact_ids: z.array(z.string()),
  emotional_tone: z.enum([
    'calm',
    'guarded',
    'nervous',
    'defensive',
    'distressed',
    'cooperative',
    'hostile',
    'evasive',
    'breaking',
  ]),
  suggested_expression: z.enum([
    'neutral',
    'frown',
    'wide_eyed',
    'clenched',
    'averted_gaze',
    'relieved',
    'smirk',
    'trembling',
  ]),
  animation_cue: z.enum([
    'idle_breathe',
    'lean_forward',
    'lean_back',
    'head_shake',
    'nod',
    'glances_away',
    'hand_gesture',
    'tense_posture',
  ]),
  trust_delta: z.number().min(-30).max(30),
  stress_delta: z.number().min(-30).max(30),
  cooperation_delta: z.number().min(-30).max(30),
  provider: z.enum(['rule_based', 'groq', 'cached']),
  fallback_used: z.boolean(),
  rejected_fact_ids: z.array(z.string()).optional(),
  warnings: z.array(z.string()).optional(),
});

const CharacterSaveStateSchema = z.object({
  trust: z.number().min(0).max(100),
  stress: z.number().min(0).max(100),
  cooperation: z.number().min(0).max(100),
  emotionalState: z.string().min(1),
  disclosedFactIds: z.array(z.string()),
  interviewCount: z.number().int().min(0),
  lastTopic: z.string().optional(),
});

export const AccusationSubmissionSchema = z.object({
  caseId: z.string().optional(),
  culpritId: z.string().min(1),
  motiveId: z.string().min(1),
  opportunityEventId: z.string().min(1),
  supportingEvidenceIds: z.array(z.string()).min(1),
  contradictoryTestimonyIds: z.array(z.string()),
  keyEventIds: z.array(z.string()),
  explanation: z.string().min(10).max(2500),
});

export const EvaluationResultSchema = z.object({
  isCorrect: z.boolean(),
  verdict: z.enum(['solved', 'partial', 'wrong_culprit', 'insufficient_proof']),
  score: z.number().min(0).max(100),
  grade: z.enum(['S', 'A', 'B', 'C', 'D', 'F']),
  culpritMatched: z.boolean(),
  motiveMatched: z.boolean(),
  opportunityMatched: z.boolean(),
  matchedEvidenceIds: z.array(z.string()),
  missingEvidenceIds: z.array(z.string()),
  misleadingEvidenceUsedIds: z.array(z.string()),
  matchedContradictionIds: z.array(z.string()),
  matchedTimelineEventIds: z.array(z.string()),
  xpAwarded: z.number().int().min(0),
  feedbackSummary: z.string().min(1),
  canonicalReveal: z.object({
    culpritId: z.string().min(1),
    motiveSummary: z.string().min(1),
    opportunitySummary: z.string().min(1),
    keyRevealText: z.string().min(1),
  }),
});

export const TimelineProgressSchema = z.object({
  caseId: z.string().nullable(),
  orderIds: z.array(z.string()),
  customClaims: z.array(
    z.object({
      id: z.string(),
      sourceType: z.enum(['event', 'claim']),
      refId: z.string(),
      timestamp: z.string(),
      title: z.string(),
      description: z.string(),
      locationId: z.string(),
      participantIds: z.array(z.string()),
      canonicalOrderIndex: z.number().optional(),
      statusTag: z.enum(['Confirmed', 'Claimed', 'Estimated', 'Disputed', 'Unknown']),
    }),
  ),
  tagOverrides: z.record(
    z.string(),
    z.enum(['Confirmed', 'Claimed', 'Estimated', 'Disputed', 'Unknown']),
  ),
  compareIds: z.array(z.string()),
});

export const SaveGameSchema = z.object({
  schemaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  saveId: z.string().min(1),
  slotType: z.enum(['auto', 'manual']),
  slotIndex: z.number().int().min(0).max(20),
  savedAt: z.string().min(1),
  playTimeSeconds: z.number().min(0),
  caseId: z.string().min(1),
  caseTitle: z.string().min(1),
  caseSeed: z.union([z.string(), z.number()]),
  mode: z.enum(['story', 'procedural', 'daily', 'custom']),
  difficulty: z.enum(['standard', 'detective', 'inspector', 'mastermind']),
  currentPhase: z.enum([
    'briefing',
    'investigation',
    'interrogation',
    'deduction',
    'accusation',
    'resolved',
  ]),
  currentLocationId: z.string().min(1),
  discoveredEvidenceIds: z.array(z.string()),
  inspectedEvidenceIds: z.array(z.string()),
  solvedForensicIds: z.array(z.string()),
  discoveredFactIds: z.array(z.string()),
  unlockedLocationIds: z.array(z.string()),
  unlockedDeductionIds: z.array(z.string()),
  pinnedEvidenceIds: z.array(z.string()),
  characterStates: z.record(z.string(), CharacterSaveStateSchema),
  boardLayout: z.object({
    nodes: z.array(
      z.object({
        id: z.string().min(1),
        position: z.object({ x: z.number(), y: z.number() }),
        nodeType: z.string().min(1),
        refId: z.string().min(1),
      }),
    ),
    edges: z.array(
      z.object({
        id: z.string().min(1),
        source: z.string().min(1),
        target: z.string().min(1),
        label: z.string().optional(),
      }),
    ),
  }),
  notes: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string().max(160),
      body: z.string().max(4000),
      linkedEntityIds: z.array(z.string()),
      updatedAt: z.string().min(1),
    }),
  ),
  dialogueHistory: z.array(
    z.object({
      id: z.string().min(1),
      characterId: z.string().min(1),
      speaker: z.enum(['player', 'character', 'system']),
      text: z.string().min(1),
      timestamp: z.string().min(1),
      presentedEvidenceIds: z.array(z.string()).optional(),
      disclosedFactIds: z.array(z.string()).optional(),
    }),
  ),
  accusationDraft: AccusationSubmissionSchema.partial()
    .extend({
      culpritId: z.string().optional(),
      motiveId: z.string().optional(),
      opportunityEventId: z.string().optional(),
      explanation: z.string().max(2500).optional(),
    })
    .nullable()
    .optional(),
  caseDefinition: CaseSchema.optional(),
  lastEvaluation: EvaluationResultSchema.nullable().optional(),
  timelineProgress: TimelineProgressSchema.optional(),
  timeLimitSeconds: z.number().int().min(60).max(86400).nullable().optional(),
  hintsUsed: z.number().int().min(0).optional(),
  unlockedHintTier: z.number().int().min(0).max(5).optional(),
  checksum: z.string().optional(),
});

export const SaveExportBundleSchema = z.object({
  exportVersion: z.string().min(1),
  exportedAt: z.string().min(1),
  saves: z.array(SaveGameSchema),
  completions: z
    .array(
      z.object({
        id: z.string().min(1),
        caseId: z.string().min(1),
        caseTitle: z.string().min(1),
        mode: z.enum(['story', 'procedural', 'daily', 'custom']),
        difficulty: z.enum(['standard', 'detective', 'inspector', 'mastermind']),
        completedAt: z.string().min(1),
        score: z.number().min(0).max(100),
        grade: z.enum(['S', 'A', 'B', 'C', 'D', 'F']),
        playTimeSeconds: z.number().min(0),
        culpritMatched: z.boolean(),
      }),
    )
    .optional(),
  dailyRecords: z
    .array(
      z.object({
        dateKey: z.string().min(1),
        seedString: z.string().min(1),
        caseId: z.string().min(1),
        completed: z.boolean(),
        score: z.number().min(0).max(100),
        grade: z.enum(['S', 'A', 'B', 'C', 'D', 'F']).optional(),
        completedAt: z.string().optional(),
      }),
    )
    .optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
});

export const CaseValidationResultSchema = z.object({
  valid: z.boolean(),
  errors: z.array(
    z.object({
      code: z.string().min(1),
      path: z.string(),
      message: z.string().min(1),
      severity: z.enum(['error', 'warning']),
    }),
  ),
  warnings: z.array(
    z.object({
      code: z.string().min(1),
      path: z.string(),
      message: z.string().min(1),
      severity: z.enum(['error', 'warning']),
    }),
  ),
  metrics: z.object({
    suspectCount: z.number().int().min(0),
    evidenceCount: z.number().int().min(0),
    reachableEvidenceCount: z.number().int().min(0),
    decisiveDeductionCount: z.number().int().min(0),
    timelineEventCount: z.number().int().min(0),
    graphNodeCount: z.number().int().min(0),
    graphEdgeCount: z.number().int().min(0),
  }),
});

export function parseCaseDefinition(input: unknown): GroundTruth {
  return CaseSchema.parse(input) as GroundTruth;
}

export function parseSaveGame(input: unknown): SaveGameFile {
  return SaveGameSchema.parse(input) as SaveGameFile;
}

export function parseSaveExportBundle(input: unknown): SaveExportBundle {
  return SaveExportBundleSchema.parse(input) as SaveExportBundle;
}

export function parseAccusationSubmission(input: unknown): AccusationSubmission {
  return AccusationSubmissionSchema.parse(input) as AccusationSubmission;
}

export function parseEvaluationResult(input: unknown): EvaluationResult {
  return EvaluationResultSchema.parse(input) as EvaluationResult;
}

export function parseDialogueResponse(input: unknown): DialogueResponse {
  return DialogueResponseSchema.parse(input) as DialogueResponse;
}

export function parseCaseValidationResult(input: unknown): CaseValidationResult {
  return CaseValidationResultSchema.parse(input) as CaseValidationResult;
}
