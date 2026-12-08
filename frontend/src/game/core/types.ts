export type ThemePreset =
  'midnight-noir' | 'crimson-incident' | 'winter-silence' | 'archive' | 'high-contrast';

export type QualityPreset = 'low' | 'medium' | 'high' | 'cinematic';
export type TextScale = 'sm' | 'md' | 'lg' | 'xl';

export type CaseMode = 'story' | 'procedural' | 'daily' | 'custom';
export type DifficultyLevel = 'standard' | 'detective' | 'inspector' | 'mastermind';
export type GamePhase =
  'briefing' | 'investigation' | 'interrogation' | 'deduction' | 'accusation' | 'resolved';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Incident {
  id: string;
  title: string;
  summary: string;
  incidentType: 'homicide' | 'poisoning' | 'theft' | 'sabotage' | 'disappearance' | 'espionage';
  occurredAt: string;
  locationId: string;
  discoveryTime: string;
  weather?: string;
  atmosphereTags?: string[];
}

export interface Victim {
  id: string;
  name: string;
  age: number;
  occupation: string;
  background: string;
  causeOfDeath: string;
  timeOfDeathWindow: {
    earliest: string;
    latest: string;
  };
  lastSeenLocationId: string;
  lastSeenAt: string;
}

export interface Motive {
  id: string;
  category:
    | 'financial'
    | 'blackmail'
    | 'revenge'
    | 'coverup'
    | 'inheritance'
    | 'professional'
    | 'ideological';
  summary: string;
  detailedReasoning: string;
  targetCharacterId: string;
  supportingFactIds: string[];
  relatedEvidenceIds: string[];
}

export interface Opportunity {
  id: string;
  eventId: string;
  locationId: string;
  windowStart: string;
  windowEnd: string;
  mechanism: string;
  accessMethod: string;
  alibiWeakness: string;
  corroboratingEvidenceIds: string[];
}

export type PrimaryEmotion =
  | 'calm'
  | 'guarded'
  | 'nervous'
  | 'defensive'
  | 'distressed'
  | 'cooperative'
  | 'hostile'
  | 'calculating';

export interface EmotionalState {
  primary: PrimaryEmotion;
  intensity: number;
  composure: number;
}

export interface Character {
  id: string;
  name: string;
  age: number;
  occupation: string;
  background: string;
  personality: string;
  speakingStyle: string;
  emotionalState: EmotionalState;
  initialTrust: number;
  stress: number;
  cooperation: number;
  publicTestimony: string;
  knownFactIds: string[];
  hiddenSecretIds: string[];
  outfitPalette: {
    primary: string;
    secondary: string;
    accent: string;
  };
  voicePitch: number;
  isSuspect?: boolean;
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  orderIndex: number;
  title: string;
  description: string;
  locationId: string;
  participantIds: string[];
  isKeyEvent: boolean;
  visibility: 'public' | 'discoverable' | 'hidden';
}

export interface Location {
  id: string;
  name: string;
  description: string;
  zone: string;
  scenePreset?: string;
  connectedLocationIds: string[];
  unlockedByDefault: boolean;
  unlockCondition?: {
    requiredEvidenceIds?: string[];
    requiredFactIds?: string[];
  };
  ambientProfile?: string;
  hotspotCoords?: Vec3;
}

export interface Relationship {
  id: string;
  fromCharacterId: string;
  toCharacterId: string;
  type: string;
  description: string;
  tensionLevel: number;
  isPublic: boolean;
}

export interface DisclosureRule {
  factId: string;
  statement: string;
  conditionType:
    | 'always'
    | 'trust_threshold'
    | 'stress_threshold'
    | 'evidence_presented'
    | 'contradiction_exposed';
  requiredEvidenceIds?: string[];
  requiredFactIds?: string[];
  minTrust?: number;
  minStress?: number;
  contradictsTestimonyId?: string;
  hintText?: string;
}

export interface CharacterKnowledge {
  characterId: string;
  knownFactIds: string[];
  witnessedEventIds: string[];
  suspectedCharacterIds?: string[];
  disclosureRules: DisclosureRule[];
}

export interface InspectableDetail {
  id: string;
  label: string;
  detailText: string;
  revealsFactIds: string[];
  hotspotOffset?: Vec3;
}

export type EvidenceCategory =
  | 'physical'
  | 'document'
  | 'digital'
  | 'forensic'
  | 'biological'
  | 'audio'
  | 'financial'
  | 'personal';

export type ForensicPuzzleType =
  | 'none'
  | 'uv_scan'
  | 'fingerprint'
  | 'cipher'
  | 'audio_spectrum'
  | 'timeline_align'
  | 'chemical_trace'
  | 'document_compare';

export interface Evidence {
  id: string;
  name: string;
  category: EvidenceCategory;
  description: string;
  locationId: string;
  discoveryCondition: {
    type: 'default' | 'inspect' | 'forensic' | 'testimony' | 'unlock';
    requiredEvidenceIds?: string[];
    requiredFactIds?: string[];
    hotspotId?: string;
  };
  inspectableDetails: InspectableDetail[];
  forensicPuzzleType: ForensicPuzzleType;
  forensicFindings: string;
  relatedEventIds: string[];
  relatedCharacterIds: string[];
  provenance: string;
  relatedDeductionIds: string[];
  isMisleading: boolean;
  misleadingExplanation: string | null;
}

export interface Testimony {
  id: string;
  characterId: string;
  statement: string;
  claimedTimelineEventIds: string[];
  claimedLocationId: string;
  claimedTimeWindow: {
    start: string;
    end: string;
  };
  isTruthful: boolean;
  contradictionIds: string[];
  contradictedByEvidenceIds: string[];
  topicTags?: string[];
}

export interface InnocentSecret {
  id: string;
  characterId: string;
  summary: string;
  reasonForHiding: string;
  relatedEvidenceIds: string[];
  relatedFactIds: string[];
  isRedHerring: boolean;
}

export interface DecisiveDeduction {
  id: string;
  title: string;
  conclusion: string;
  requiredEvidenceIds: string[];
  requiredTestimonyIds: string[];
  requiredFactIds: string[];
  disprovesCharacterIds: string[];
  implicatesCharacterId: string | null;
  points: number;
}

export interface ProofConditions {
  requiredCulpritId: string;
  requiredMotiveId: string;
  requiredOpportunityEventId: string;
  minimumSupportingEvidenceCount: number;
  requiredEvidenceIds: string[];
  requiredContradictoryTestimonyIds: string[];
  requiredKeyEventIds: string[];
  minimumDeductionScore: number;
}

export type GraphNodeType =
  | 'Character'
  | 'Evidence'
  | 'Location'
  | 'Event'
  | 'Motive'
  | 'Testimony'
  | 'Relationship'
  | 'Deduction';

export type GraphEdgeType =
  | 'KNOWS'
  | 'WAS_PRESENT_AT'
  | 'CONTRADICTS'
  | 'SUPPORTS'
  | 'BELONGS_TO'
  | 'RELATED_TO'
  | 'OCCURRED_BEFORE'
  | 'CONFIRMS'
  | 'RULES_OUT';

export interface GraphNode {
  id: string;
  type: GraphNodeType;
  label: string;
  refId: string;
  metadata?: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: GraphEdgeType;
  weight?: number;
  label?: string;
  isHidden?: boolean;
}

export interface KnowledgeGraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GroundTruth {
  caseId: string;
  seed: string | number;
  generatorVersion: string;
  schemaVersion: string;
  chapter: number;
  mode: CaseMode;
  difficulty: DifficultyLevel;
  title: string;
  subtitle?: string;
  synopsis?: string;
  themePreset?: ThemePreset;
  incident: Incident;
  victim: Victim;
  culpritId: string;
  motive: Motive;
  opportunity: Opportunity;
  characters: Character[];
  canonicalTimeline: TimelineEvent[];
  locations: Location[];
  relationships: Relationship[];
  characterKnowledge: CharacterKnowledge[];
  evidence: Evidence[];
  testimonies: Testimony[];
  innocentSecrets: InnocentSecret[];
  decisiveDeductions: DecisiveDeduction[];
  proofConditions: ProofConditions;
  knowledgeGraph: KnowledgeGraphData;
}

export type CaseDefinition = GroundTruth;

export type EmotionalTone =
  | 'calm'
  | 'guarded'
  | 'nervous'
  | 'defensive'
  | 'distressed'
  | 'cooperative'
  | 'hostile'
  | 'evasive'
  | 'breaking';

export type SuggestedExpression =
  | 'neutral'
  | 'frown'
  | 'wide_eyed'
  | 'clenched'
  | 'averted_gaze'
  | 'relieved'
  | 'smirk'
  | 'trembling';

export type AnimationCue =
  | 'idle_breathe'
  | 'lean_forward'
  | 'lean_back'
  | 'head_shake'
  | 'nod'
  | 'glances_away'
  | 'hand_gesture'
  | 'tense_posture';

export interface PermittedFact {
  factId: string;
  statement: string;
  alreadyDisclosed: boolean;
  minTrust?: number;
  minStress?: number;
  requiredEvidenceIds?: string[];
}

export interface PresentedEvidenceSummary {
  id: string;
  name: string;
  category: string;
  summary: string;
}

export interface DialogueRequest {
  caseId: string;
  sessionId?: string;
  characterId: string;
  characterProfile: {
    name: string;
    occupation: string;
    personality: string;
    speakingStyle: string;
    emotionalState: string;
    trust: number;
    stress: number;
    cooperation: number;
    voicePitch?: number;
  };
  permittedFacts: PermittedFact[];
  interviewSummary: string;
  playerQuestion: string;
  presentedEvidence: PresentedEvidenceSummary[];
  disclosureRules?: Record<string, unknown>[];
  turnNumber: number;
}

export interface StructuredDialogueOutput {
  dialogue_text: string;
  disclosed_fact_ids: string[];
  emotional_tone: EmotionalTone;
  suggested_expression: SuggestedExpression;
  animation_cue: AnimationCue;
}

export interface DialogueResponse extends StructuredDialogueOutput {
  trust_delta: number;
  stress_delta: number;
  cooperation_delta: number;
  provider: 'rule_based' | 'groq' | 'cached';
  fallback_used: boolean;
  rejected_fact_ids?: string[];
  warnings?: string[];
}

export interface CharacterSaveState {
  trust: number;
  stress: number;
  cooperation: number;
  emotionalState: string;
  disclosedFactIds: string[];
  interviewCount: number;
  lastTopic?: string;
}

export interface BoardNodeLayout {
  id: string;
  position: { x: number; y: number };
  nodeType: string;
  refId: string;
}

export interface BoardEdgeLayout {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface BoardLayout {
  nodes: BoardNodeLayout[];
  edges: BoardEdgeLayout[];
}

export interface PlayerNote {
  id: string;
  title: string;
  body: string;
  linkedEntityIds: string[];
  updatedAt: string;
}

export interface DialogueEntry {
  id: string;
  characterId: string;
  speaker: 'player' | 'character' | 'system';
  text: string;
  timestamp: string;
  presentedEvidenceIds?: string[];
  disclosedFactIds?: string[];
}

export interface AccusationSubmission {
  caseId?: string;
  culpritId: string;
  motiveId: string;
  opportunityEventId: string;
  supportingEvidenceIds: string[];
  contradictoryTestimonyIds: string[];
  keyEventIds: string[];
  explanation: string;
}

export interface EvaluationResult {
  isCorrect: boolean;
  verdict: 'solved' | 'partial' | 'wrong_culprit' | 'insufficient_proof';
  score: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D' | 'F';
  culpritMatched: boolean;
  motiveMatched: boolean;
  opportunityMatched: boolean;
  matchedEvidenceIds: string[];
  missingEvidenceIds: string[];
  misleadingEvidenceUsedIds: string[];
  matchedContradictionIds: string[];
  matchedTimelineEventIds: string[];
  xpAwarded: number;
  feedbackSummary: string;
  canonicalReveal: {
    culpritId: string;
    motiveSummary: string;
    opportunitySummary: string;
    keyRevealText: string;
  };
}

export interface TimelineProgress {
  caseId: string | null;
  orderIds: string[];
  customClaims: Array<{
    id: string;
    sourceType: 'event' | 'claim';
    refId: string;
    timestamp: string;
    title: string;
    description: string;
    locationId: string;
    participantIds: string[];
    canonicalOrderIndex?: number;
    statusTag: 'Confirmed' | 'Claimed' | 'Estimated' | 'Disputed' | 'Unknown';
  }>;
  tagOverrides: Record<string, 'Confirmed' | 'Claimed' | 'Estimated' | 'Disputed' | 'Unknown'>;
  compareIds: string[];
}

export interface SaveGameFile {
  schemaVersion: string;
  saveId: string;
  slotType: 'auto' | 'manual';
  slotIndex: number;
  savedAt: string;
  playTimeSeconds: number;
  caseId: string;
  caseTitle: string;
  caseSeed: string | number;
  mode: CaseMode;
  difficulty: DifficultyLevel;
  currentPhase: GamePhase;
  currentLocationId: string;
  discoveredEvidenceIds: string[];
  inspectedEvidenceIds: string[];
  solvedForensicIds: string[];
  discoveredFactIds: string[];
  unlockedLocationIds: string[];
  unlockedDeductionIds: string[];
  pinnedEvidenceIds: string[];
  characterStates: Record<string, CharacterSaveState>;
  boardLayout: BoardLayout;
  notes: PlayerNote[];
  dialogueHistory: DialogueEntry[];
  accusationDraft?: Partial<AccusationSubmission> | null;
  caseDefinition?: GroundTruth;
  lastEvaluation?: EvaluationResult | null;
  timelineProgress?: TimelineProgress;
  timeLimitSeconds?: number | null;
  hintsUsed?: number;
  unlockedHintTier?: number;
  checksum?: string;
}

export interface ValidationIssue {
  code: string;
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface CaseValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  metrics: {
    suspectCount: number;
    evidenceCount: number;
    reachableEvidenceCount: number;
    decisiveDeductionCount: number;
    timelineEventCount: number;
    graphNodeCount: number;
    graphEdgeCount: number;
  };
}

export interface CaseCompletionRecord {
  id: string;
  caseId: string;
  caseTitle: string;
  mode: CaseMode;
  difficulty: DifficultyLevel;
  completedAt: string;
  score: number;
  grade: EvaluationResult['grade'];
  playTimeSeconds: number;
  culpritMatched: boolean;
}

export interface DailyRecord {
  dateKey: string;
  seedString: string;
  caseId: string;
  completed: boolean;
  score: number;
  grade?: EvaluationResult['grade'];
  completedAt?: string;
}

export interface SettingsRecord {
  id: string;
  themePreset: ThemePreset;
  qualityPreset: QualityPreset;
  textScale: TextScale;
  highContrast: boolean;
  reducedMotion: boolean;
  subtitlesEnabled: boolean;
  lowStimulationAudio: boolean;
  voiceSynthesisEnabled: boolean;
  aiEnhancementEnabled: boolean;
  volumes: {
    master: number;
    music: number;
    sfx: number;
    environment: number;
    voices: number;
  };
  muted: boolean;
}

export interface SaveExportBundle {
  exportVersion: string;
  exportedAt: string;
  saves: SaveGameFile[];
  completions?: CaseCompletionRecord[];
  dailyRecords?: DailyRecord[];
  settings?: Partial<SettingsRecord>;
}
