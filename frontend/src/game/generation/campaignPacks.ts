import type { DifficultyLevel, GroundTruth, ThemePreset } from '../core/types';
import { generateMysteryCase } from './mysteryGenerator';

export interface CasePackMetadata {
  caseId: string;
  chapter: number;
  title: string;
  subtitle: string;
  synopsis: string;
  difficulty: DifficultyLevel;
  themePreset: ThemePreset;
  category: 'campaign' | 'cold_case';
  fileName: string;
}

/**
 * Ultra-detailed flagship Chapter I — The Midnight Caller.
 * Handcrafted noir mystery with layered alibis, switchboard logs,
 * shattered study pendulum, innocent secrets, and multi-path clues.
 */
export const CHAPTER_1_MIDNIGHT_CALLER: GroundTruth = {
  caseId: 'ch01_midnight_caller',
  seed: 'paradox-chapter-01-midnight-caller',
  generatorVersion: '1.0.0',
  schemaVersion: '1.0.0',
  chapter: 1,
  mode: 'story',
  difficulty: 'standard',
  title: 'Chapter I — The Midnight Caller',
  subtitle: 'A pre-recorded telephone call masks the exact minute of Arthur Vance’s murder.',
  synopsis:
    'At 22:45, Blackwood Manor’s switchboard logged an outgoing call from Arthur Vance’s locked study—yet Arthur had been dead beside his shattered grandfather clock since 22:18. Untangle four insiders’ motives before dawn.',
  themePreset: 'midnight-noir',
  incident: {
    id: 'inc_ch01_midnight_caller',
    title: 'Murder in the East Study',
    summary:
      'Arthur Vance was struck down at 22:18 while preparing to expose forged horology audits; a timed relay call at 22:45 faked his survival.',
    incidentType: 'homicide',
    occurredAt: '22:18',
    locationId: 'loc_study',
    discoveryTime: '23:05',
    weather: 'Cold Vesper rainstorm',
    atmosphereTags: ['midnight-rain', 'switchboard', 'clockwork', 'noir'],
  },
  victim: {
    id: 'vic_arthur_vance',
    name: 'Arthur Vance',
    age: 62,
    occupation: 'Master Horologist & Estate Patron',
    background:
      'Renowned collector of mechanical automata who quietly scheduled an independent morning audit of workshop commissions.',
    causeOfDeath: 'Blunt trauma from a brass pendulum counterweight',
    timeOfDeathWindow: { earliest: '22:15', latest: '22:25' },
    lastSeenLocationId: 'loc_study',
    lastSeenAt: '22:00',
  },
  culpritId: 'char_julian_knox',
  motive: {
    id: 'mot_embezzlement_coverup',
    category: 'coverup',
    summary: 'Concealing £18,000 in diverted bespoke watch escapements before the 09:00 audit',
    detailedReasoning:
      'Senior apprentice Julian Knox systematically substituted brass replicas for gold escapements across eighteen months. When Arthur flagged the discrepancy for morning audit, Julian confronted him at 22:18 and staged the 22:45 switchboard call.',
    targetCharacterId: 'vic_arthur_vance',
    supportingFactIds: ['fact_uv_ledger_forgeries', 'fact_audit_ultimatum'],
    relatedEvidenceIds: ['ev_embezzlement_ledger'],
  },
  opportunity: {
    id: 'opp_ch01_study',
    eventId: 'evt_study_assault',
    locationId: 'loc_study',
    windowStart: '22:15',
    windowEnd: '22:25',
    mechanism:
      'Struck Arthur beside the grandfather clock at 22:18, set the hands ahead to 22:45, and triggered a delayed relay strip on the conservatory switchboard.',
    accessMethod: 'Used the internal horology passage and conservatory night latch key.',
    alibiWeakness:
      'Julian swore he heard the 22:45 chime while answering Arthur’s 22:45 phone call—impossible once the pendulum snapped at 22:18.',
    corroboratingEvidenceIds: ['ev_shattered_pendulum', 'ev_stained_cufflink'],
  },
  characters: [
    {
      id: 'char_julian_knox',
      name: 'Julian Knox',
      age: 34,
      occupation: 'Senior Horology Apprentice',
      background: 'Trained under Arthur for nine years and oversaw workshop parts procurement.',
      personality: 'Composed, exacting, quietly defensive when questioned about workshop accounts.',
      speakingStyle: 'Formal, precise phrasing anchored in exact clock times.',
      emotionalState: { primary: 'guarded', intensity: 44, composure: 78 },
      initialTrust: 45,
      stress: 38,
      cooperation: 54,
      publicTestimony:
        'I stayed inside the conservatory from 22:00 to 23:00; I distinctly heard the study clock strike 22:45 when Arthur rang my extension.',
      knownFactIds: ['fact_audit_ultimatum', 'fact_uv_ledger_forgeries', 'fact_clock_tampering'],
      hiddenSecretIds: ['sec_julian_cufflink'],
      outfitPalette: { primary: '#171D29', secondary: '#252C36', accent: '#B89B65' },
      voicePitch: 0.91,
      isSuspect: true,
    },
    {
      id: 'char_elena_rostova',
      name: 'Elena Rostova',
      age: 41,
      occupation: 'Estate Archivist',
      background:
        'Cataloging the Blackwood archives while secretly searching for documents exonerating her late father.',
      personality: 'Observant, anxious, fiercely protective of archival correspondence.',
      speakingStyle: 'Literary, measured sentences with subtle hesitations.',
      emotionalState: { primary: 'nervous', intensity: 52, composure: 64 },
      initialTrust: 54,
      stress: 46,
      cooperation: 70,
      publicTestimony:
        'I walked the gallery corridor shortly after 22:15 when the study pendulum cracked mid-chime; no 22:45 chime ever rang.',
      knownFactIds: ['fact_clock_stopped_early', 'fact_archive_deed'],
      hiddenSecretIds: ['sec_elena_deed'],
      outfitPalette: { primary: '#261C24', secondary: '#101218', accent: '#D7BE91' },
      voicePitch: 1.08,
      isSuspect: true,
    },
    {
      id: 'char_marcus_bell',
      name: 'Marcus Bell',
      age: 49,
      occupation: 'Private Financier',
      background: 'Extended discreet private credit to Arthur and arrived earlier in the evening.',
      personality: 'Curt, impatient, uneasy about public scrutiny of private loans.',
      speakingStyle: 'Direct, clipped statements focused on receipts and departure times.',
      emotionalState: { primary: 'defensive', intensity: 56, composure: 55 },
      initialTrust: 38,
      stress: 50,
      cooperation: 48,
      publicTestimony:
        'I stepped out of the manor gate before 22:05 after settling my note; I overheard Julian arguing near the workshop earlier.',
      knownFactIds: ['fact_marcus_early_exit', 'fact_argument_overheard'],
      hiddenSecretIds: ['sec_marcus_debt'],
      outfitPalette: { primary: '#22242C', secondary: '#121318', accent: '#8F303B' },
      voicePitch: 0.84,
      isSuspect: true,
    },
    {
      id: 'char_helena_vane',
      name: 'Helena Vane',
      age: 39,
      occupation: 'Night Switchboard Operator',
      background: 'Monitored the manor’s antique brass switchboard and night entry log.',
      personality: 'Attentive, weary, observant of click patterns on the relay board.',
      speakingStyle: 'Hushed, methodical voice attentive to electrical clicks and chimes.',
      emotionalState: { primary: 'calm', intensity: 30, composure: 80 },
      initialTrust: 62,
      stress: 32,
      cooperation: 76,
      publicTestimony:
        'The 22:45 call from the study lasted four seconds of dead tape hiss—someone rigged the timer relay.',
      knownFactIds: ['fact_switchboard_hiss'],
      hiddenSecretIds: [],
      outfitPalette: { primary: '#192228', secondary: '#0F1317', accent: '#527D87' },
      voicePitch: 1.03,
      isSuspect: true,
    },
  ],
  canonicalTimeline: [
    {
      id: 'evt_marcus_arrival',
      timestamp: '21:45',
      orderIndex: 0,
      title: 'Marcus Enters Conservatory Path',
      description: 'Marcus enters quietly in muddy boots to collect a private promissory payment.',
      locationId: 'loc_conservatory',
      participantIds: ['char_marcus_bell', 'vic_arthur_vance'],
      isKeyEvent: false,
      visibility: 'discoverable',
    },
    {
      id: 'evt_marcus_exit',
      timestamp: '22:05',
      orderIndex: 1,
      title: 'Marcus Departs Manor Gate',
      description: 'Marcus exits before curfew after hearing Julian arguing near the workshop.',
      locationId: 'loc_workshop',
      participantIds: ['char_marcus_bell'],
      isKeyEvent: false,
      visibility: 'public',
    },
    {
      id: 'evt_study_assault',
      timestamp: '22:18',
      orderIndex: 2,
      title: 'Fatal Study Confrontation',
      description:
        'Julian confronts Arthur over the morning audit and strikes him beside the grandfather clock, shearing the pendulum at 22:18.',
      locationId: 'loc_study',
      participantIds: ['char_julian_knox', 'vic_arthur_vance'],
      isKeyEvent: true,
      visibility: 'hidden',
    },
    {
      id: 'evt_clock_tampering',
      timestamp: '22:24',
      orderIndex: 3,
      title: 'Staged 22:45 Clock & Phone Relay',
      description:
        'Julian advances the stopped hands to 22:45, rigs a delayed telephone loop, and retreats through the conservatory dropping a cufflink.',
      locationId: 'loc_conservatory',
      participantIds: ['char_julian_knox'],
      isKeyEvent: true,
      visibility: 'hidden',
    },
    {
      id: 'evt_body_found',
      timestamp: '23:05',
      orderIndex: 4,
      title: 'Body Discovered in Study',
      description: 'Elena discovers Arthur inside the study and alerts Helena at the switchboard.',
      locationId: 'loc_study',
      participantIds: ['char_elena_rostova', 'char_helena_vane', 'vic_arthur_vance'],
      isKeyEvent: false,
      visibility: 'public',
    },
  ],
  locations: [
    {
      id: 'loc_study',
      name: "Vance's Study",
      description: 'Mahogany study anchored by a shattered grandfather clock and brass telephone.',
      zone: 'East Study',
      scenePreset: 'study',
      connectedLocationIds: ['loc_workshop', 'loc_conservatory'],
      unlockedByDefault: true,
      ambientProfile: 'clock_and_rain',
      hotspotCoords: { x: 0, y: 1.2, z: 0 },
    },
    {
      id: 'loc_workshop',
      name: 'Horology Workshop',
      description: 'Workbench rows strewn with brass escapements and UV-marked accounting ledgers.',
      zone: 'West Workshop',
      scenePreset: 'corporate',
      connectedLocationIds: ['loc_study', 'loc_conservatory'],
      unlockedByDefault: true,
      ambientProfile: 'fluorescent_hum',
      hotspotCoords: { x: -4, y: 0.9, z: 2 },
    },
    {
      id: 'loc_conservatory',
      name: 'Rain-Swept Conservatory',
      description: 'Glasshouse annex overlooking the garden gate where rain hammers iron frames.',
      zone: 'Garden Annex',
      scenePreset: 'conservatory',
      connectedLocationIds: ['loc_study', 'loc_workshop'],
      unlockedByDefault: false,
      unlockCondition: { requiredEvidenceIds: ['ev_brass_key'], requiredFactIds: [] },
      ambientProfile: 'rain_window',
      hotspotCoords: { x: 5, y: 1.0, z: -3 },
    },
  ],
  relationships: [
    {
      id: 'rel_julian_arthur',
      fromCharacterId: 'char_julian_knox',
      toCharacterId: 'vic_arthur_vance',
      type: 'apprentice_mentor',
      description: 'Nine-year apprenticeship fractured by Arthur’s audit notice.',
      tensionLevel: 88,
      isPublic: false,
    },
    {
      id: 'rel_elena_arthur',
      fromCharacterId: 'char_elena_rostova',
      toCharacterId: 'vic_arthur_vance',
      type: 'archivist_patron',
      description: 'Archival cataloging contract strained by old family records.',
      tensionLevel: 42,
      isPublic: true,
    },
    {
      id: 'rel_marcus_arthur',
      fromCharacterId: 'char_marcus_bell',
      toCharacterId: 'vic_arthur_vance',
      type: 'creditor_debtor',
      description: 'Private loan settled earlier in cash.',
      tensionLevel: 58,
      isPublic: false,
    },
    {
      id: 'rel_helena_arthur',
      fromCharacterId: 'char_helena_vane',
      toCharacterId: 'vic_arthur_vance',
      type: 'staff_employer',
      description: 'Long-serving night operator trusted with manor relays.',
      tensionLevel: 18,
      isPublic: true,
    },
  ],
  characterKnowledge: [
    {
      characterId: 'char_julian_knox',
      knownFactIds: ['fact_audit_ultimatum', 'fact_uv_ledger_forgeries', 'fact_clock_tampering'],
      witnessedEventIds: ['evt_study_assault', 'evt_clock_tampering'],
      suspectedCharacterIds: ['char_marcus_bell'],
      disclosureRules: [
        {
          factId: 'fact_audit_ultimatum',
          statement:
            'Arthur mentioned an inventory audit for tomorrow morning, though I assumed it was routine.',
          conditionType: 'stress_threshold',
          minStress: 46,
          hintText: 'Press Julian on tomorrow’s scheduled audit.',
        },
        {
          factId: 'fact_uv_ledger_forgeries',
          statement:
            'Those UV bench stamps are mine, yes—I substituted alloys temporarily to keep deadlines!',
          conditionType: 'evidence_presented',
          requiredEvidenceIds: ['ev_embezzlement_ledger'],
          hintText: 'Confront Julian with the UV-scanned ledger.',
        },
      ],
    },
    {
      characterId: 'char_elena_rostova',
      knownFactIds: ['fact_clock_stopped_early', 'fact_archive_deed'],
      witnessedEventIds: ['evt_body_found'],
      suspectedCharacterIds: ['char_julian_knox'],
      disclosureRules: [
        {
          factId: 'fact_clock_stopped_early',
          statement:
            'I heard the study clock snap violently at 22:18 from the gallery—there was never a 22:45 chime.',
          conditionType: 'always',
          contradictsTestimonyId: 'test_julian_alibi',
        },
        {
          factId: 'fact_archive_deed',
          statement:
            'I copied a 1904 estate deed to clear my father’s name, nothing connected to tonight’s murder.',
          conditionType: 'trust_threshold',
          minTrust: 62,
        },
      ],
    },
    {
      characterId: 'char_marcus_bell',
      knownFactIds: ['fact_marcus_early_exit', 'fact_argument_overheard'],
      witnessedEventIds: ['evt_marcus_arrival', 'evt_marcus_exit'],
      suspectedCharacterIds: ['char_julian_knox'],
      disclosureRules: [
        {
          factId: 'fact_argument_overheard',
          statement:
            'Before I walked out at 22:05, Julian and Arthur were shouting about missing gold escapements.',
          conditionType: 'trust_threshold',
          minTrust: 48,
        },
        {
          factId: 'fact_marcus_early_exit',
          statement:
            'Those muddy bootprints are mine from 21:45—I came quietly to collect a cash repayment and left before 22:05.',
          conditionType: 'evidence_presented',
          requiredEvidenceIds: ['ev_muddy_bootprint'],
        },
      ],
    },
    {
      characterId: 'char_helena_vane',
      knownFactIds: ['fact_switchboard_hiss'],
      witnessedEventIds: ['evt_body_found'],
      suspectedCharacterIds: ['char_julian_knox'],
      disclosureRules: [
        {
          factId: 'fact_switchboard_hiss',
          statement:
            'When the 22:45 study extension lit up, there was only mechanical relay hum—no living voice on the line.',
          conditionType: 'always',
          contradictsTestimonyId: 'test_julian_alibi',
        },
      ],
    },
  ],
  evidence: [
    {
      id: 'ev_shattered_pendulum',
      name: 'Shattered Grandfather Pendulum',
      category: 'forensic',
      description:
        'Clock dial reads 22:45, yet the internal escapement sheared permanently at the 22:18 gear notch.',
      locationId: 'loc_study',
      discoveryCondition: { type: 'default', hotspotId: 'hs_grandfather_clock' },
      inspectableDetails: [
        {
          id: 'det_gear_notch',
          label: 'Forced Minute Hand',
          detailText: 'Fresh brass filings prove the hands were pushed forward after 22:18.',
          revealsFactIds: ['fact_clock_tampering'],
        },
      ],
      forensicPuzzleType: 'timeline_align',
      forensicFindings:
        'Gear-tooth deformation fixes the impact at 22:18; someone manually forced the hands to 22:45.',
      relatedEventIds: ['evt_study_assault', 'evt_clock_tampering'],
      relatedCharacterIds: ['char_julian_knox', 'char_elena_rostova'],
      provenance: 'Inside Arthur Vance’s study clock cabinet.',
      relatedDeductionIds: ['ded_tampered_clock'],
      isMisleading: false,
      misleadingExplanation: null,
    },
    {
      id: 'ev_brass_key',
      name: 'Conservatory Night Latch Key',
      category: 'physical',
      description: 'Heavy brass-and-iron key dropped beside the study switchboard telephone.',
      locationId: 'loc_study',
      discoveryCondition: { type: 'default', hotspotId: 'hs_study_desk' },
      inspectableDetails: [
        {
          id: 'det_key_tag',
          label: 'Engraved Tag',
          detailText: 'Stamped "Annex Glasshouse — Night Latch".',
          revealsFactIds: [],
        },
      ],
      forensicPuzzleType: 'none',
      forensicFindings: 'Unlocks the Rain-Swept Conservatory annex.',
      relatedEventIds: ['evt_clock_tampering'],
      relatedCharacterIds: ['char_julian_knox'],
      provenance: 'Beside the study telephone blotter.',
      relatedDeductionIds: [],
      isMisleading: false,
      misleadingExplanation: null,
    },
    {
      id: 'ev_embezzlement_ledger',
      name: 'UV-Marked Workshop Ledger',
      category: 'financial',
      description:
        'Procurement ledger with scrubbed cost lines and faint ultraviolet bench stamps.',
      locationId: 'loc_workshop',
      discoveryCondition: { type: 'default', hotspotId: 'hs_workbench_drawer' },
      inspectableDetails: [
        {
          id: 'det_uv_stamp',
          label: 'Hidden UV Entries',
          detailText: 'Exposes £18,000 in diverted gold parts initialed "JK-07".',
          revealsFactIds: ['fact_uv_ledger_forgeries'],
        },
      ],
      forensicPuzzleType: 'uv_scan',
      forensicFindings:
        'Ultraviolet illumination uncovers forged invoices initialed JK-07 (Julian Knox) flagged for tomorrow’s audit.',
      relatedEventIds: ['evt_study_assault'],
      relatedCharacterIds: ['char_julian_knox'],
      provenance: 'Locked tray inside the horology workshop.',
      relatedDeductionIds: ['ded_workshop_audit'],
      isMisleading: false,
      misleadingExplanation: null,
    },
    {
      id: 'ev_muddy_bootprint',
      name: 'Muddy Conservatory Bootprint',
      category: 'physical',
      description: 'Size-10 boot mark near the garden glass threshold.',
      locationId: 'loc_conservatory',
      discoveryCondition: {
        type: 'unlock',
        requiredEvidenceIds: ['ev_brass_key'],
        hotspotId: 'hs_garden_door',
      },
      inspectableDetails: [
        {
          id: 'det_mud_crust',
          label: 'Dry Crust Rim',
          detailText: 'Soil dried at 21:45—half an hour before the 22:18 attack.',
          revealsFactIds: ['fact_marcus_early_exit'],
        },
      ],
      forensicPuzzleType: 'chemical_trace',
      forensicFindings:
        'Moisture evaporation places this bootprint at 21:45 during Marcus Bell’s early loan visit.',
      relatedEventIds: ['evt_marcus_arrival'],
      relatedCharacterIds: ['char_marcus_bell'],
      provenance: 'Garden threshold of the conservatory.',
      relatedDeductionIds: [],
      isMisleading: true,
      misleadingExplanation:
        'Belongs to Marcus Bell from his 21:45 loan collection prior to his documented 22:05 departure.',
    },
    {
      id: 'ev_stained_cufflink',
      name: 'Oil-Stained Gear Cufflink',
      category: 'personal',
      description: 'Bespoke silver cufflink wedged beneath the conservatory switchboard table.',
      locationId: 'loc_conservatory',
      discoveryCondition: {
        type: 'unlock',
        requiredEvidenceIds: ['ev_brass_key'],
        hotspotId: 'hs_potting_bench',
      },
      inspectableDetails: [
        {
          id: 'det_oil_trace',
          label: 'Clock Oil & Blood Smudge',
          detailText: 'Matches the study grandfather clock lubricant and Julian’s shirt cuff.',
          revealsFactIds: ['fact_clock_tampering'],
        },
      ],
      forensicPuzzleType: 'chemical_trace',
      forensicFindings:
        'Spectrometry ties the antique sperm-whale clock oil directly to Vance’s study clock and Julian Knox.',
      relatedEventIds: ['evt_study_assault', 'evt_clock_tampering'],
      relatedCharacterIds: ['char_julian_knox'],
      provenance: 'Wedged under the conservatory bench.',
      relatedDeductionIds: ['ded_workshop_audit'],
      isMisleading: false,
      misleadingExplanation: null,
    },
  ],
  testimonies: [
    {
      id: 'test_julian_alibi',
      characterId: 'char_julian_knox',
      statement:
        'I stayed inside the conservatory from 22:00 to 23:00 and heard the study clock strike 22:45 on Arthur’s call.',
      claimedTimelineEventIds: ['evt_clock_tampering'],
      claimedLocationId: 'loc_conservatory',
      claimedTimeWindow: { start: '22:00', end: '23:00' },
      isTruthful: false,
      contradictionIds: ['ded_tampered_clock'],
      contradictedByEvidenceIds: ['ev_shattered_pendulum', 'ev_stained_cufflink'],
      topicTags: ['alibi', 'clock', 'phone'],
    },
    {
      id: 'test_elena_chime',
      characterId: 'char_elena_rostova',
      statement: 'The study pendulum snapped abruptly around 22:18; no 22:45 chime occurred.',
      claimedTimelineEventIds: ['evt_study_assault'],
      claimedLocationId: 'loc_study',
      claimedTimeWindow: { start: '22:15', end: '22:25' },
      isTruthful: true,
      contradictionIds: [],
      contradictedByEvidenceIds: [],
      topicTags: ['clock', 'timeline'],
    },
    {
      id: 'test_marcus_exit',
      characterId: 'char_marcus_bell',
      statement: 'I cleared the manor gate before 22:05 after hearing Julian argue with Arthur.',
      claimedTimelineEventIds: ['evt_marcus_exit'],
      claimedLocationId: 'loc_workshop',
      claimedTimeWindow: { start: '21:45', end: '22:05' },
      isTruthful: true,
      contradictionIds: [],
      contradictedByEvidenceIds: [],
      topicTags: ['argument', 'departure'],
    },
    {
      id: 'test_helena_relay',
      characterId: 'char_helena_vane',
      statement: 'The 22:45 study line carried four seconds of relay hiss with no human speech.',
      claimedTimelineEventIds: ['evt_clock_tampering'],
      claimedLocationId: 'loc_study',
      claimedTimeWindow: { start: '22:44', end: '22:46' },
      isTruthful: true,
      contradictionIds: [],
      contradictedByEvidenceIds: [],
      topicTags: ['switchboard', 'phone'],
    },
  ],
  innocentSecrets: [
    {
      id: 'sec_elena_deed',
      characterId: 'char_elena_rostova',
      summary: 'Elena photographed a 1904 deed to clear her late father’s archival record.',
      reasonForHiding: 'Feared losing archival access before finishing her research.',
      relatedEvidenceIds: [],
      relatedFactIds: ['fact_archive_deed'],
      isRedHerring: false,
    },
    {
      id: 'sec_marcus_debt',
      characterId: 'char_marcus_bell',
      summary: 'Marcus entered through the conservatory at 21:45 to collect a cash debt repayment.',
      reasonForHiding: 'Avoided police inquiry into unlicensed lending.',
      relatedEvidenceIds: ['ev_muddy_bootprint'],
      relatedFactIds: ['fact_marcus_early_exit'],
      isRedHerring: true,
    },
  ],
  decisiveDeductions: [
    {
      id: 'ded_tampered_clock',
      title: 'Falsified 22:45 Chime & Caller Relay',
      conclusion:
        'The study clock stopped at 22:18 and the 22:45 chime was fabricated, shattering Julian Knox’s alibi.',
      requiredEvidenceIds: ['ev_shattered_pendulum'],
      requiredTestimonyIds: ['test_julian_alibi', 'test_elena_chime', 'test_helena_relay'],
      requiredFactIds: [
        'fact_clock_tampering',
        'fact_clock_stopped_early',
        'fact_switchboard_hiss',
      ],
      disprovesCharacterIds: [],
      implicatesCharacterId: 'char_julian_knox',
      points: 50,
    },
    {
      id: 'ded_workshop_audit',
      title: 'Embezzlement Motive & Conservatory Cufflink',
      conclusion:
        'UV ledger forgeries and the oil-stained cufflink confirm Julian Knox’s motive and movement from the study.',
      requiredEvidenceIds: ['ev_embezzlement_ledger', 'ev_stained_cufflink'],
      requiredTestimonyIds: ['test_marcus_exit'],
      requiredFactIds: ['fact_uv_ledger_forgeries'],
      disprovesCharacterIds: ['char_marcus_bell', 'char_elena_rostova', 'char_helena_vane'],
      implicatesCharacterId: 'char_julian_knox',
      points: 50,
    },
  ],
  proofConditions: {
    requiredCulpritId: 'char_julian_knox',
    requiredMotiveId: 'mot_embezzlement_coverup',
    requiredOpportunityEventId: 'evt_study_assault',
    minimumSupportingEvidenceCount: 2,
    requiredEvidenceIds: ['ev_shattered_pendulum', 'ev_embezzlement_ledger', 'ev_stained_cufflink'],
    requiredContradictoryTestimonyIds: ['test_julian_alibi'],
    requiredKeyEventIds: ['evt_study_assault', 'evt_clock_tampering'],
    minimumDeductionScore: 70,
  },
  knowledgeGraph: {
    nodes: [
      { id: 'n_julian', type: 'Character', label: 'Julian Knox', refId: 'char_julian_knox' },
      { id: 'n_elena', type: 'Character', label: 'Elena Rostova', refId: 'char_elena_rostova' },
      { id: 'n_marcus', type: 'Character', label: 'Marcus Bell', refId: 'char_marcus_bell' },
      { id: 'n_helena', type: 'Character', label: 'Helena Vane', refId: 'char_helena_vane' },
      { id: 'n_study', type: 'Location', label: "Vance's Study", refId: 'loc_study' },
      { id: 'n_workshop', type: 'Location', label: 'Horology Workshop', refId: 'loc_workshop' },
      { id: 'n_conservatory', type: 'Location', label: 'Conservatory', refId: 'loc_conservatory' },
      {
        id: 'n_evt_assault',
        type: 'Event',
        label: 'Study Assault (22:18)',
        refId: 'evt_study_assault',
      },
      {
        id: 'n_evt_tamper',
        type: 'Event',
        label: 'Clock & Relay Staging (22:24)',
        refId: 'evt_clock_tampering',
      },
      {
        id: 'n_ev_pendulum',
        type: 'Evidence',
        label: 'Shattered Pendulum',
        refId: 'ev_shattered_pendulum',
      },
      {
        id: 'n_ev_ledger',
        type: 'Evidence',
        label: 'UV Workshop Ledger',
        refId: 'ev_embezzlement_ledger',
      },
      {
        id: 'n_ev_cufflink',
        type: 'Evidence',
        label: 'Oil-Stained Cufflink',
        refId: 'ev_stained_cufflink',
      },
      {
        id: 'n_ev_bootprint',
        type: 'Evidence',
        label: 'Muddy Bootprint',
        refId: 'ev_muddy_bootprint',
      },
      {
        id: 'n_motive',
        type: 'Motive',
        label: 'Embezzlement Cover-Up',
        refId: 'mot_embezzlement_coverup',
      },
      {
        id: 'n_test_julian',
        type: 'Testimony',
        label: "Julian's 22:45 Alibi",
        refId: 'test_julian_alibi',
      },
      {
        id: 'n_ded_clock',
        type: 'Deduction',
        label: 'Falsified 22:45 Chime',
        refId: 'ded_tampered_clock',
      },
    ],
    edges: [
      {
        id: 'eg_1',
        source: 'n_julian',
        target: 'n_evt_assault',
        type: 'WAS_PRESENT_AT',
        weight: 1,
        isHidden: true,
      },
      {
        id: 'eg_2',
        source: 'n_evt_assault',
        target: 'n_evt_tamper',
        type: 'OCCURRED_BEFORE',
        weight: 1,
      },
      {
        id: 'eg_3',
        source: 'n_ev_pendulum',
        target: 'n_test_julian',
        type: 'CONTRADICTS',
        weight: 1,
      },
      { id: 'eg_4', source: 'n_ev_ledger', target: 'n_motive', type: 'SUPPORTS', weight: 0.95 },
      { id: 'eg_5', source: 'n_ev_cufflink', target: 'n_julian', type: 'BELONGS_TO', weight: 1 },
      {
        id: 'eg_6',
        source: 'n_ev_cufflink',
        target: 'n_evt_assault',
        type: 'CONFIRMS',
        weight: 0.92,
      },
      { id: 'eg_7', source: 'n_ev_bootprint', target: 'n_marcus', type: 'BELONGS_TO', weight: 0.8 },
      {
        id: 'eg_8',
        source: 'n_ev_bootprint',
        target: 'n_evt_assault',
        type: 'RULES_OUT',
        weight: 0.75,
      },
      { id: 'eg_9', source: 'n_elena', target: 'n_ev_pendulum', type: 'KNOWS', weight: 0.9 },
      {
        id: 'eg_10',
        source: 'n_helena',
        target: 'n_test_julian',
        type: 'CONTRADICTS',
        weight: 0.88,
      },
      { id: 'eg_11', source: 'n_ded_clock', target: 'n_study', type: 'RELATED_TO', weight: 0.9 },
    ],
  },
};

export const CAMPAIGN_CHAPTERS: GroundTruth[] = [
  CHAPTER_1_MIDNIGHT_CALLER,
  generateMysteryCase({
    seed: 'paradox-chapter-02-silent-gallery',
    caseIdOverride: 'ch02_silent_gallery',
    chapter: 2,
    mode: 'story',
    difficulty: 'detective',
    themePreset: 'archive',
    venuePreset: 'gallery',
    titleOverride: 'Chapter II — The Silent Gallery',
    subtitleOverride:
      'A vanished canvas, a poisoned restoration mist, and an altered security loop.',
  }),
  generateMysteryCase({
    seed: 'paradox-chapter-03-room-407',
    caseIdOverride: 'ch03_room_407',
    chapter: 3,
    mode: 'story',
    difficulty: 'detective',
    themePreset: 'crimson-incident',
    venuePreset: 'telephone',
    titleOverride: 'Chapter III — Room 407',
    subtitleOverride:
      'Behind a magnetically sealed hotel door, the guest inside fell twenty minutes early.',
  }),
  generateMysteryCase({
    seed: 'paradox-chapter-04-echoes-vesper',
    caseIdOverride: 'ch04_echoes_of_vesper',
    chapter: 4,
    mode: 'story',
    difficulty: 'inspector',
    themePreset: 'winter-silence',
    venuePreset: 'winter',
    titleOverride: 'Chapter IV — Echoes of Vesper',
    subtitleOverride: 'An abandoned platform terminal and a falsified railway signal tape.',
  }),
  generateMysteryCase({
    seed: 'paradox-chapter-05-glass-witness',
    caseIdOverride: 'ch05_glass_witness',
    chapter: 5,
    mode: 'story',
    difficulty: 'inspector',
    themePreset: 'midnight-noir',
    venuePreset: 'gallery',
    titleOverride: 'Chapter V — The Glass Witness',
    subtitleOverride: 'Reflections across rain-wet glass expose a two-stage cover-up.',
  }),
  generateMysteryCase({
    seed: 'paradox-chapter-06-paradox-protocol',
    caseIdOverride: 'ch06_paradox_protocol',
    chapter: 6,
    mode: 'story',
    difficulty: 'mastermind',
    themePreset: 'crimson-incident',
    venuePreset: 'clockwork',
    titleOverride: 'Chapter VI — The Paradox Protocol',
    subtitleOverride:
      'Eight Bureau insiders, overlapping alibis, and the conspiracy behind every cold file.',
  }),
];

export const COLD_CASES: GroundTruth[] = [
  generateMysteryCase({
    seed: 'paradox-cold-case-01-pier-fog',
    caseIdOverride: 'cold-case-1',
    chapter: 1,
    mode: 'story',
    difficulty: 'inspector',
    themePreset: 'winter-silence',
    venuePreset: 'winter',
    titleOverride: 'Cold Case #041 — Pier 9 Fog',
    subtitleOverride: 'Sealed 1998 harbor homicide reopened with newly digitized signal tapes.',
  }),
  generateMysteryCase({
    seed: 'paradox-cold-case-02-winter-ledger',
    caseIdOverride: 'cold-case-2',
    chapter: 2,
    mode: 'story',
    difficulty: 'mastermind',
    themePreset: 'archive',
    venuePreset: 'clockwork',
    titleOverride: 'Cold Case #089 — The Winter Ledger',
    subtitleOverride: 'An unrecovered vault manifesto linking three syndicate witnesses.',
  }),
];

export function getCampaignChapter(chapterNumber: number): GroundTruth | undefined {
  return CAMPAIGN_CHAPTERS.find((c) => c.chapter === chapterNumber);
}

export function getColdCase(caseId: string): GroundTruth | undefined {
  const normalized = caseId.replaceAll('_', '-');
  return COLD_CASES.find((c) => c.caseId === caseId || c.caseId === normalized);
}

export function getAllBuiltInCases(): GroundTruth[] {
  return [...CAMPAIGN_CHAPTERS, ...COLD_CASES];
}

export function getBuiltInCaseById(caseId: string): GroundTruth | undefined {
  return getAllBuiltInCases().find((c) => c.caseId === caseId);
}

export const BUILT_IN_CASE_MANIFEST: CasePackMetadata[] = getAllBuiltInCases().map((c) => ({
  caseId: c.caseId,
  chapter: c.chapter,
  title: c.title,
  subtitle: c.subtitle ?? '',
  synopsis: c.synopsis ?? '',
  difficulty: c.difficulty,
  themePreset: c.themePreset ?? 'midnight-noir',
  category: c.caseId.startsWith('cold') ? 'cold_case' : 'campaign',
  fileName: `${c.caseId}.json`,
}));
