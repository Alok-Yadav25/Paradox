import { getUtcDailySeed, SeededRng } from '../core/rng';
import type {
  CaseMode,
  Character,
  CharacterKnowledge,
  DecisiveDeduction,
  DifficultyLevel,
  Evidence,
  GraphEdge,
  GraphNode,
  GroundTruth,
  InnocentSecret,
  Location,
  Relationship,
  Testimony,
  ThemePreset,
  TimelineEvent,
} from '../core/types';
import { solveCaseAutomated, type SolverResult } from '../validation/automatedSolver';
import { validateCase } from '../validation/caseValidator';
import type { CaseValidationResult } from '../core/types';
import {
  CASE_THEME_BLUEPRINTS,
  DIFFICULTY_SCALING,
  MOTIVE_BLUEPRINTS,
  SUSPECT_POOL,
  VENUE_BLUEPRINTS,
  VICTIM_POOL,
} from './templates';

export interface GenerateMysteryOptions {
  seed: string | number;
  difficulty?: DifficultyLevel;
  mode?: CaseMode;
  chapter?: number;
  themePreset?: ThemePreset;
  titleOverride?: string;
  subtitleOverride?: string;
  caseIdOverride?: string;
  venuePreset?: string;
}

export interface MysteryGenerationResult {
  caseDef: GroundTruth;
  validation: CaseValidationResult;
  solver: SolverResult;
  attemptsUsed: number;
  usedFallback: boolean;
}

const MAX_GENERATION_ATTEMPTS = 8;

function sanitizeCaseId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^[^a-z0-9]+/, 'c_')
    .slice(0, 60);
  return cleaned.length >= 3 ? cleaned : `case_${cleaned}01`;
}

function buildCandidateCase(options: GenerateMysteryOptions, attemptSeed: string): GroundTruth {
  const rng = new SeededRng(attemptSeed);
  const difficulty: DifficultyLevel = options.difficulty ?? 'detective';
  const mode: CaseMode = options.mode ?? 'procedural';
  const chapter = Math.max(1, options.chapter ?? 1);
  const scaling = DIFFICULTY_SCALING[difficulty];

  const themeBlueprint = options.venuePreset
    ? (CASE_THEME_BLUEPRINTS.find((t) => t.id === options.venuePreset) ??
      rng.pick(CASE_THEME_BLUEPRINTS))
    : rng.pick(CASE_THEME_BLUEPRINTS);

  const motiveBlueprint = rng.pick(MOTIVE_BLUEPRINTS);
  const victimRaw = rng.pick(VICTIM_POOL);
  const victimName = victimRaw.name.charAt(0).toUpperCase() + victimRaw.name.slice(1);
  const victimId = 'vic_primary';

  // 1. World (Locations)
  const shuffledVenues = rng.shuffle(VENUE_BLUEPRINTS).slice(0, scaling.locationCount);
  const locations: Location[] = shuffledVenues.map((v, idx) => {
    const id = `loc_${v.preset}_${idx + 1}`;
    const isLockedAnnex = idx === 2;
    return {
      id,
      name: v.name,
      description: v.description,
      zone: v.zone,
      scenePreset: v.preset,
      connectedLocationIds: [],
      unlockedByDefault: !isLockedAnnex,
      unlockCondition: isLockedAnnex
        ? { requiredEvidenceIds: ['ev_access_key'], requiredFactIds: [] }
        : undefined,
      ambientProfile: v.ambientProfile,
      hotspotCoords: { x: (idx - 1) * 3, y: 1.0, z: (idx % 2 === 0 ? 1 : -1) * 2 },
    };
  });

  // Connect all locations cleanly
  const allLocIds = locations.map((l) => l.id);
  for (const loc of locations) {
    loc.connectedLocationIds = allLocIds.filter((id) => id !== loc.id);
  }

  const primaryLoc = locations[0]!;
  const secondaryLoc = locations[1]!;
  const lockedAnnexLoc = locations[2] ?? locations[0]!;

  // 2. Characters
  const pickedBlueprints = rng.shuffle(SUSPECT_POOL).slice(0, scaling.suspectCount);
  const culpritIndex = rng.int(0, pickedBlueprints.length - 1);
  const witnessIndex = (culpritIndex + 1) % pickedBlueprints.length;
  const innocentIndices = pickedBlueprints
    .map((_, idx) => idx)
    .filter((idx) => idx !== culpritIndex);

  const characters: Character[] = pickedBlueprints.map((bp, idx) => {
    const charId = `char_${bp.firstName.toLowerCase()}_${bp.lastName.toLowerCase()}`;
    const isCulprit = idx === culpritIndex;
    const isWitness = idx === witnessIndex;

    let publicTestimony = `I remained in ${secondaryLoc.name} reviewing correspondence from 21:55 onward and heard nothing until 23:05.`;
    if (isCulprit) {
      publicTestimony = `I stayed inside ${lockedAnnexLoc.name} from 22:00 to 23:00 and heard the chime echo cleanly at 22:45.`;
    } else if (isWitness) {
      publicTestimony = `I passed the corridor outside ${primaryLoc.name} around 22:18 and heard a sharp snap followed by silence—there was no 22:45 signal.`;
    }

    return {
      id: charId,
      name: `${bp.firstName} ${bp.lastName}`,
      age: bp.age,
      occupation: bp.occupation,
      background: bp.background,
      personality: bp.personality,
      speakingStyle: bp.speakingStyle,
      emotionalState: {
        primary: bp.defaultEmotion,
        intensity: isCulprit ? 46 : rng.int(28, 58),
        composure: isCulprit ? 76 : rng.int(52, 80),
      },
      initialTrust: isWitness ? 58 : rng.int(35, 55),
      stress: isCulprit ? 40 : rng.int(25, 50),
      cooperation: isWitness ? 70 : rng.int(44, 66),
      publicTestimony,
      knownFactIds: isCulprit
        ? ['fact_culprit_motive', 'fact_culprit_presence', 'fact_audit_pressure']
        : isWitness
          ? ['fact_witness_corridor_time']
          : [`fact_innocent_alibi_${idx}`],
      hiddenSecretIds: isCulprit ? ['sec_culprit_presence'] : [`sec_innocent_${idx}`],
      outfitPalette: bp.palette,
      voicePitch: bp.voicePitch,
      isSuspect: true,
    };
  });

  const culprit = characters[culpritIndex]!;
  const witness = characters[witnessIndex]!;

  // 3. Relationships
  const relationships: Relationship[] = characters.map((char, idx) => ({
    id: `rel_${char.id}_victim`,
    fromCharacterId: char.id,
    toCharacterId: victimId,
    type: idx === culpritIndex ? 'conflicted_insider' : 'professional_associate',
    description:
      idx === culpritIndex
        ? `${char.name} faced acute scrutiny from ${victimName} over recent discrepancies.`
        : `${char.name} maintained formal dealings with ${victimName}.`,
    tensionLevel: idx === culpritIndex ? 86 : rng.int(25, 62),
    isPublic: idx !== culpritIndex,
  }));

  // 4. Incident & Motive & Opportunity
  const motiveId = `mot_${motiveBlueprint.category}`;
  const motiveSummary = motiveBlueprint.summaryTemplate;
  const motiveReasoning = motiveBlueprint.reasoningTemplate
    .replaceAll('{culprit}', culprit.name)
    .replaceAll('{victim}', victimName);

  const opportunityEventId = 'evt_incident_act';
  const coverupEventId = 'evt_alibi_staging';

  // 5. Canonical Timeline (strictly increasing timestamps & orderIndex)
  const canonicalTimeline: TimelineEvent[] = [
    {
      id: 'evt_early_arrival',
      timestamp: '21:40',
      orderIndex: 0,
      title: `${characters[innocentIndices[0]!]!.name} Arrives Early`,
      description: `${characters[innocentIndices[0]!]!.name} steps into ${secondaryLoc.name} briefly to settle an unrelated private matter before departing.`,
      locationId: secondaryLoc.id,
      participantIds: [characters[innocentIndices[0]!]!.id, victimId],
      isKeyEvent: false,
      visibility: 'discoverable',
    },
    {
      id: 'evt_early_exit',
      timestamp: '22:02',
      orderIndex: 1,
      title: 'Witnesses Depart Main Wing',
      description: `${innocentIndices
        .slice(0, 2)
        .map((i) => characters[i]!.name)
        .join(' and ')} clear the main corridor before the critical window.`,
      locationId: secondaryLoc.id,
      participantIds: innocentIndices.slice(0, 2).map((i) => characters[i]!.id),
      isKeyEvent: false,
      visibility: 'public',
    },
    {
      id: opportunityEventId,
      timestamp: '22:18',
      orderIndex: 2,
      title: 'Fatal Confrontation',
      description: `${culprit.name} confronts ${victimName} inside ${primaryLoc.name} and strikes decisively, damaging the scene mechanism.`,
      locationId: primaryLoc.id,
      participantIds: [culprit.id, victimId],
      isKeyEvent: true,
      visibility: 'hidden',
    },
    {
      id: coverupEventId,
      timestamp: '22:24',
      orderIndex: 3,
      title: 'Staged 22:45 Alibi Manipulation',
      description: `${culprit.name} stages the time marker to 22:45 and slips into ${lockedAnnexLoc.name}, leaving behind trace residue.`,
      locationId: lockedAnnexLoc.id,
      participantIds: [culprit.id],
      isKeyEvent: true,
      visibility: 'hidden',
    },
    {
      id: 'evt_scene_discovery',
      timestamp: '23:05',
      orderIndex: 4,
      title: 'Incident Discovered',
      description: `${witness.name} raises the alarm inside ${primaryLoc.name} and Bureau lockdown begins.`,
      locationId: primaryLoc.id,
      participantIds: [witness.id, victimId],
      isKeyEvent: false,
      visibility: 'public',
    },
  ];

  // 6. Evidence (Guaranteed acyclic reachability DAG + Red Herrings)
  const evAnchor: Evidence = {
    id: 'ev_forensic_anchor',
    name: themeBlueprint.anchorEvidenceName,
    category: themeBlueprint.anchorCategory,
    description: `Recovered in ${primaryLoc.name}; indicates activity at 22:45 yet mechanical fracture marks 22:18.`,
    locationId: primaryLoc.id,
    discoveryCondition: { type: 'default', hotspotId: 'hs_primary_anchor' },
    inspectableDetails: [
      {
        id: 'det_anchor_time',
        label: 'Fractured Time Marker',
        detailText: 'Shows manual tampering occurred after 22:18.',
        revealsFactIds: ['fact_contradicts_culprit_alibi'],
      },
    ],
    forensicPuzzleType: themeBlueprint.anchorPuzzle,
    forensicFindings: themeBlueprint.anchorFinding,
    relatedEventIds: [opportunityEventId, coverupEventId],
    relatedCharacterIds: [culprit.id, witness.id],
    provenance: `Collected near the focal fixture in ${primaryLoc.name}.`,
    relatedDeductionIds: ['ded_alibi_shatter'],
    isMisleading: false,
    misleadingExplanation: null,
  };

  const evAccessKey: Evidence = {
    id: 'ev_access_key',
    name: 'Master Annex Latch Key',
    category: 'physical',
    description: `Heavy brass latch key stamped for ${lockedAnnexLoc.name}.`,
    locationId: primaryLoc.id,
    discoveryCondition: { type: 'default', hotspotId: 'hs_annex_key' },
    inspectableDetails: [
      {
        id: 'det_key_stamp',
        label: 'Keyway Engraving',
        detailText: `Opens ${lockedAnnexLoc.name} after curfew hours.`,
        revealsFactIds: [],
      },
    ],
    forensicPuzzleType: 'none',
    forensicFindings: `Standard master key fitted to ${lockedAnnexLoc.name}.`,
    relatedEventIds: [coverupEventId],
    relatedCharacterIds: [culprit.id],
    provenance: `Found on the side console inside ${primaryLoc.name}.`,
    relatedDeductionIds: [],
    isMisleading: false,
    misleadingExplanation: null,
  };

  const evMotiveLedger: Evidence = {
    id: 'ev_motive_ledger',
    name: motiveBlueprint.evidenceName,
    category: motiveBlueprint.evidenceCategory,
    description: `Locked-drawer document from ${secondaryLoc.name} revealing severe financial and reputational pressure.`,
    locationId: secondaryLoc.id,
    discoveryCondition: { type: 'default', hotspotId: 'hs_motive_record' },
    inspectableDetails: [
      {
        id: 'det_motive_cipher',
        label: 'Authorizing Initials',
        detailText: `Links irregular discrepancies directly to ${culprit.name}.`,
        revealsFactIds: ['fact_culprit_motive'],
      },
    ],
    forensicPuzzleType: motiveBlueprint.puzzleType,
    forensicFindings: motiveBlueprint.forensicFindings.replaceAll('{culprit}', culprit.name),
    relatedEventIds: [opportunityEventId],
    relatedCharacterIds: [culprit.id],
    provenance: `Secured inside ${secondaryLoc.name}.`,
    relatedDeductionIds: ['ded_motive_link'],
    isMisleading: false,
    misleadingExplanation: null,
  };

  const evSceneTrace: Evidence = {
    id: 'ev_scene_trace',
    name: themeBlueprint.sceneTraceName,
    category: 'personal',
    description: `Dropped inside ${lockedAnnexLoc.name} bearing fresh forensic trace matching ${primaryLoc.name}.`,
    locationId: lockedAnnexLoc.id,
    discoveryCondition: {
      type: 'unlock',
      requiredEvidenceIds: ['ev_access_key'],
      hotspotId: 'hs_annex_trace',
    },
    inspectableDetails: [
      {
        id: 'det_trace_match',
        label: 'Cross-Room Trace',
        detailText: `Places ${culprit.name} in ${primaryLoc.name} at 22:18 and ${lockedAnnexLoc.name} immediately afterward.`,
        revealsFactIds: ['fact_culprit_presence'],
      },
    ],
    forensicPuzzleType: themeBlueprint.sceneTracePuzzle,
    forensicFindings: themeBlueprint.sceneTraceFinding,
    relatedEventIds: [opportunityEventId, coverupEventId],
    relatedCharacterIds: [culprit.id],
    provenance: `Recovered beneath the counter inside ${lockedAnnexLoc.name}.`,
    relatedDeductionIds: ['ded_motive_link'],
    isMisleading: false,
    misleadingExplanation: null,
  };

  const evidenceList: Evidence[] = [evAnchor, evAccessKey, evMotiveLedger, evSceneTrace];

  if (scaling.includeCorroboration) {
    const corroborationLoc = locations[3] ?? secondaryLoc;
    evidenceList.push({
      id: 'ev_corridor_log',
      name: 'Corridor Entry Register',
      category: 'digital',
      description: `Automated time-log verifying innocent departures prior to 22:05 in ${corroborationLoc.name}.`,
      locationId: corroborationLoc.id,
      discoveryCondition: { type: 'default', hotspotId: 'hs_corridor_log' },
      inspectableDetails: [
        {
          id: 'det_exit_entries',
          label: 'Stamped Departures',
          detailText: 'Confirms innocent suspects cleared the wing before 22:05.',
          revealsFactIds: ['fact_innocents_cleared'],
        },
      ],
      forensicPuzzleType: 'document_compare',
      forensicFindings:
        'Entry log timestamps corroborate innocent suspects leaving prior to the 22:18 attack.',
      relatedEventIds: ['evt_early_exit'],
      relatedCharacterIds: innocentIndices.slice(0, 2).map((i) => characters[i]!.id),
      provenance: `Desk terminal inside ${corroborationLoc.name}.`,
      relatedDeductionIds: ['ded_motive_link'],
      isMisleading: false,
      misleadingExplanation: null,
    });
  }

  const innocentSecrets: InnocentSecret[] = [];
  for (let r = 0; r < scaling.redHerringCount; r += 1) {
    const innocentChar = characters[innocentIndices[r % innocentIndices.length]!]!;
    const redLoc = locations[(r + 1) % locations.length]!;
    const redEvId = `ev_red_herring_${r + 1}`;
    const redFactId = `fact_innocent_alibi_${innocentIndices[r % innocentIndices.length]!}`;

    evidenceList.push({
      id: redEvId,
      name: r === 0 ? 'Muddy Threshold Print' : 'Unclaimed Coat Check Stub',
      category: 'physical',
      description: `Suspicious trace left near ${redLoc.name} earlier in the evening.`,
      locationId: redLoc.id,
      discoveryCondition: { type: 'default', hotspotId: `hs_red_${r + 1}` },
      inspectableDetails: [
        {
          id: `det_red_${r + 1}`,
          label: 'Timestamp Residue',
          detailText: `Dates the mark to 21:40 — well before the 22:18 crime.`,
          revealsFactIds: [redFactId],
        },
      ],
      forensicPuzzleType: 'none',
      forensicFindings: `Dated to 21:40, explaining ${innocentChar.name}'s earlier unrelated visit.`,
      relatedEventIds: ['evt_early_arrival'],
      relatedCharacterIds: [innocentChar.id],
      provenance: `Threshold of ${redLoc.name}.`,
      relatedDeductionIds: [],
      isMisleading: true,
      misleadingExplanation: `${innocentChar.name} left this trace at 21:40 while handling a private debt and exited prior to 22:05.`,
    });

    innocentSecrets.push({
      id: `sec_innocent_${r + 1}`,
      characterId: innocentChar.id,
      summary: `${innocentChar.name} visited briefly at 21:40 regarding an embarrassing private matter.`,
      reasonForHiding: 'Feared reputational exposure unrelated to the crime.',
      relatedEvidenceIds: [redEvId],
      relatedFactIds: [redFactId],
      isRedHerring: true,
    });
  }

  // 7. Testimonies (Culprit false testimony + Innocent truthful testimonies)
  const testimonies: Testimony[] = characters.map((char, idx) => {
    const isCulprit = idx === culpritIndex;
    return {
      id: `test_${char.id}`,
      characterId: char.id,
      statement: char.publicTestimony,
      claimedTimelineEventIds: [isCulprit ? coverupEventId : 'evt_early_exit'],
      claimedLocationId: isCulprit ? lockedAnnexLoc.id : secondaryLoc.id,
      claimedTimeWindow: isCulprit
        ? { start: '22:00', end: '23:00' }
        : { start: '21:40', end: '22:05' },
      isTruthful: !isCulprit,
      contradictionIds: isCulprit ? ['ded_alibi_shatter'] : [],
      contradictedByEvidenceIds: isCulprit ? ['ev_forensic_anchor', 'ev_scene_trace'] : [],
      topicTags: isCulprit ? ['alibi', '22:45'] : ['corridor', 'timeline'],
    };
  });

  // 8. Character Knowledge & Disclosure Rules
  const characterKnowledge: CharacterKnowledge[] = characters.map((char, idx) => {
    if (idx === culpritIndex) {
      return {
        characterId: char.id,
        knownFactIds: ['fact_audit_pressure', 'fact_culprit_motive', 'fact_culprit_presence'],
        witnessedEventIds: [opportunityEventId, coverupEventId],
        suspectedCharacterIds: [characters[innocentIndices[0]!]!.id],
        disclosureRules: [
          {
            factId: 'fact_audit_pressure',
            statement: `Yes, ${victimName} pressed me over pending records earlier, though that hardly proves foul play.`,
            conditionType: 'stress_threshold',
            minStress: Math.min(80, char.stress + 20),
            hintText: `Press ${char.name} on pending audits.`,
          },
          {
            factId: 'fact_culprit_motive',
            statement: `Wait—those marks on ${motiveBlueprint.evidenceName} were irregular authorizations I meant to settle tomorrow!`,
            conditionType: 'evidence_presented',
            requiredEvidenceIds: ['ev_motive_ledger'],
            hintText: `Present ${motiveBlueprint.evidenceName} to ${char.name}.`,
          },
        ],
      };
    }

    if (idx === witnessIndex) {
      return {
        characterId: char.id,
        knownFactIds: ['fact_witness_corridor_time'],
        witnessedEventIds: ['evt_scene_discovery'],
        suspectedCharacterIds: [culprit.id],
        disclosureRules: [
          {
            factId: 'fact_witness_corridor_time',
            statement: `I heard the sharp snap inside ${primaryLoc.name} at 22:18 sharp—no chime ever sounded at 22:45.`,
            conditionType: 'always',
            contradictsTestimonyId: `test_${culprit.id}`,
          },
        ],
      };
    }

    const secret = innocentSecrets.find((s) => s.characterId === char.id);
    return {
      characterId: char.id,
      knownFactIds: [`fact_innocent_alibi_${idx}`],
      witnessedEventIds: ['evt_early_exit'],
      suspectedCharacterIds: [],
      disclosureRules: secret
        ? [
            {
              factId: `fact_innocent_alibi_${idx}`,
              statement: `Alright—I was here at 21:40 for a personal errand, but I walked out the gate before 22:05.`,
              conditionType: 'evidence_presented',
              requiredEvidenceIds: secret.relatedEvidenceIds,
            },
          ]
        : [
            {
              factId: `fact_innocent_alibi_${idx}`,
              statement: `I departed the wing before 22:05 and can verify my route on the entry register.`,
              conditionType: 'trust_threshold',
              minTrust: Math.min(85, char.initialTrust + 20),
            },
          ],
    };
  });

  // 9. Decisive Deductions
  const decisiveDeductions: DecisiveDeduction[] = [
    {
      id: 'ded_alibi_shatter',
      title: 'Shattered 22:45 Alibi',
      conclusion: `${themeBlueprint.anchorEvidenceName} and ${witness.name}'s witness testimony prove the incident happened at 22:18, invalidating ${culprit.name}'s 22:45 alibi.`,
      requiredEvidenceIds: ['ev_forensic_anchor'],
      requiredTestimonyIds: [`test_${culprit.id}`, `test_${witness.id}`],
      requiredFactIds: ['fact_contradicts_culprit_alibi', 'fact_witness_corridor_time'],
      disprovesCharacterIds: [],
      implicatesCharacterId: culprit.id,
      points: 50,
    },
    {
      id: 'ded_motive_link',
      title: `${motiveBlueprint.titleFragment} & Scene Trace`,
      conclusion: `${motiveBlueprint.evidenceName} and ${themeBlueprint.sceneTraceName} tie ${culprit.name} directly to motive and scene presence while clearing innocent suspects.`,
      requiredEvidenceIds: ['ev_motive_ledger', 'ev_scene_trace'],
      requiredTestimonyIds: [],
      requiredFactIds: ['fact_culprit_motive', 'fact_culprit_presence'],
      disprovesCharacterIds: innocentIndices.map((i) => characters[i]!.id),
      implicatesCharacterId: culprit.id,
      points: 50,
    },
  ];

  // 10. KnowledgeGraph
  const nodes: GraphNode[] = [
    ...characters.map((c) => ({
      id: `n_${c.id}`,
      type: 'Character' as const,
      label: c.name,
      refId: c.id,
    })),
    ...locations.map((l) => ({
      id: `n_${l.id}`,
      type: 'Location' as const,
      label: l.name,
      refId: l.id,
    })),
    ...evidenceList.map((e) => ({
      id: `n_${e.id}`,
      type: 'Evidence' as const,
      label: e.name,
      refId: e.id,
    })),
    {
      id: `n_${motiveId}`,
      type: 'Motive',
      label: motiveBlueprint.titleFragment,
      refId: motiveId,
    },
    {
      id: `n_${opportunityEventId}`,
      type: 'Event',
      label: 'Fatal Confrontation (22:18)',
      refId: opportunityEventId,
    },
    {
      id: `n_test_${culprit.id}`,
      type: 'Testimony',
      label: `${culprit.name}'s 22:45 Alibi`,
      refId: `test_${culprit.id}`,
    },
    ...decisiveDeductions.map((d) => ({
      id: `n_${d.id}`,
      type: 'Deduction' as const,
      label: d.title,
      refId: d.id,
    })),
  ];

  const edges: GraphEdge[] = [
    {
      id: 'e_culprit_present',
      source: `n_${culprit.id}`,
      target: `n_${opportunityEventId}`,
      type: 'WAS_PRESENT_AT',
      weight: 1.0,
      isHidden: true,
    },
    {
      id: 'e_anchor_contradicts',
      source: 'n_ev_forensic_anchor',
      target: `n_test_${culprit.id}`,
      type: 'CONTRADICTS',
      weight: 1.0,
    },
    {
      id: 'e_motive_supports',
      source: 'n_ev_motive_ledger',
      target: `n_${motiveId}`,
      type: 'SUPPORTS',
      weight: 0.95,
    },
    {
      id: 'e_trace_belongs',
      source: 'n_ev_scene_trace',
      target: `n_${culprit.id}`,
      type: 'BELONGS_TO',
      weight: 1.0,
    },
    {
      id: 'e_trace_confirms',
      source: 'n_ev_scene_trace',
      target: `n_${opportunityEventId}`,
      type: 'CONFIRMS',
      weight: 0.92,
    },
    {
      id: 'e_witness_knows',
      source: `n_${witness.id}`,
      target: 'n_ev_forensic_anchor',
      type: 'KNOWS',
      weight: 0.85,
    },
    {
      id: 'e_ded_rel',
      source: 'n_ded_alibi_shatter',
      target: `n_${primaryLoc.id}`,
      type: 'RELATED_TO',
      weight: 0.9,
    },
  ];

  if (innocentSecrets[0]) {
    edges.push({
      id: 'e_red_rules_out',
      source: `n_${innocentSecrets[0].relatedEvidenceIds[0]}`,
      target: `n_${opportunityEventId}`,
      type: 'RULES_OUT',
      weight: 0.75,
    });
  }

  const caseId =
    options.caseIdOverride ??
    sanitizeCaseId(`${mode}_${difficulty}_${String(options.seed).slice(0, 24)}`);

  return {
    caseId,
    seed: options.seed,
    generatorVersion: '1.0.0',
    schemaVersion: '1.0.0',
    chapter,
    mode,
    difficulty,
    title: options.titleOverride ?? `${themeBlueprint.titlePrefix} of ${primaryLoc.zone}`,
    subtitle: options.subtitleOverride ?? `A ${difficulty} investigation inside ${primaryLoc.name}`,
    synopsis: `${victimName} was found dead inside ${primaryLoc.name} after 22:18. ${characters.length} insiders remain within the cordoned premises—expose the falsified alibi and trace the real motive.`,
    themePreset: options.themePreset ?? themeBlueprint.themePreset,
    incident: {
      id: `inc_${caseId}`,
      title: themeBlueprint.titlePrefix,
      summary: `${victimName} suffered ${themeBlueprint.causeOfDeath.toLowerCase()} inside ${primaryLoc.name}.`,
      incidentType: themeBlueprint.incidentType,
      occurredAt: '22:18',
      locationId: primaryLoc.id,
      discoveryTime: '23:05',
      weather: 'Heavy midnight rain',
      atmosphereTags: ['noir', 'rain', difficulty],
    },
    victim: {
      id: victimId,
      name: victimName,
      age: victimRaw.age,
      occupation: victimRaw.occupation,
      background: `Prominent figure whose scheduled audit threatened hidden interests inside ${primaryLoc.zone}.`,
      causeOfDeath: themeBlueprint.causeOfDeath,
      timeOfDeathWindow: { earliest: '22:15', latest: '22:25' },
      lastSeenLocationId: primaryLoc.id,
      lastSeenAt: '22:00',
    },
    culpritId: culprit.id,
    motive: {
      id: motiveId,
      category: motiveBlueprint.category,
      summary: motiveSummary,
      detailedReasoning: motiveReasoning,
      targetCharacterId: victimId,
      supportingFactIds: ['fact_culprit_motive', 'fact_audit_pressure'],
      relatedEvidenceIds: ['ev_motive_ledger'],
    },
    opportunity: {
      id: 'opp_primary',
      eventId: opportunityEventId,
      locationId: primaryLoc.id,
      windowStart: '22:15',
      windowEnd: '22:25',
      mechanism: `Confronted ${victimName} in ${primaryLoc.name}, then staged the 22:45 marker.`,
      accessMethod: `Retreated via ${lockedAnnexLoc.name} using the brass annex latch key.`,
      alibiWeakness: `${culprit.name} claims to have witnessed a 22:45 chime/signal that stopped at 22:18.`,
      corroboratingEvidenceIds: ['ev_forensic_anchor', 'ev_scene_trace'],
    },
    characters,
    canonicalTimeline,
    locations,
    relationships,
    characterKnowledge,
    evidence: evidenceList,
    testimonies,
    innocentSecrets,
    decisiveDeductions,
    proofConditions: {
      requiredCulpritId: culprit.id,
      requiredMotiveId: motiveId,
      requiredOpportunityEventId: opportunityEventId,
      minimumSupportingEvidenceCount: 2,
      requiredEvidenceIds: ['ev_forensic_anchor', 'ev_motive_ledger', 'ev_scene_trace'],
      requiredContradictoryTestimonyIds: [`test_${culprit.id}`],
      requiredKeyEventIds: [opportunityEventId, coverupEventId],
      minimumDeductionScore: 70,
    },
    knowledgeGraph: {
      nodes,
      edges,
    },
  };
}

/**
 * Guaranteed verified baseline generator used if bounded retry attempts ever exhaust.
 */
export function generateVerifiedFallbackCase(options: GenerateMysteryOptions): GroundTruth {
  return buildCandidateCase(
    {
      ...options,
      seed: 'verified-fallback-canonical',
      venuePreset: 'clockwork',
    },
    'verified-fallback-canonical',
  );
}

/**
 * Full procedural mystery pipeline:
 * World -> Characters -> Relationships -> Incident & Culprit -> Motive & Opportunity ->
 * Canonical Timeline -> Evidence -> Character Knowledge -> Alibis & Testimonies ->
 * Plausible Misdirection -> Validate Constraints -> Automated Solver -> Accept or Retry.
 */
export function generateMysteryCaseWithReport(
  options: GenerateMysteryOptions,
): MysteryGenerationResult {
  const baseSeed = String(options.seed || 'paradox-default');

  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
    const attemptSeed = attempt === 0 ? baseSeed : `${baseSeed}::retry-${attempt}`;
    const candidate = buildCandidateCase(options, attemptSeed);
    const validation = validateCase(candidate);
    const solver = solveCaseAutomated(candidate);

    if (validation.valid && solver.solvable) {
      return {
        caseDef: candidate,
        validation,
        solver,
        attemptsUsed: attempt + 1,
        usedFallback: false,
      };
    }
  }

  const fallbackCase = generateVerifiedFallbackCase(options);
  return {
    caseDef: fallbackCase,
    validation: validateCase(fallbackCase),
    solver: solveCaseAutomated(fallbackCase),
    attemptsUsed: MAX_GENERATION_ATTEMPTS,
    usedFallback: true,
  };
}

export function generateMysteryCase(options: GenerateMysteryOptions): GroundTruth {
  return generateMysteryCaseWithReport(options).caseDef;
}

export function generateDailyCase(date: Date = new Date()): GroundTruth {
  const daily = getUtcDailySeed(date);
  return generateMysteryCase({
    seed: daily.seedString,
    mode: 'daily',
    difficulty: 'detective',
    caseIdOverride: sanitizeCaseId(`daily_${daily.dateKey}`),
    titleOverride: `Daily Cipher — ${daily.dateKey}`,
    subtitleOverride: `Global deterministic UTC investigation (${daily.dateKey})`,
    themePreset: 'midnight-noir',
  });
}

export function generateInfiniteCase(
  seed: string | number,
  difficulty: DifficultyLevel = 'detective',
  themePreset?: ThemePreset,
): GroundTruth {
  return generateMysteryCase({
    seed,
    mode: 'procedural',
    difficulty,
    themePreset,
  });
}
