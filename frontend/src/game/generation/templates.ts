import type {
  DifficultyLevel,
  EvidenceCategory,
  ForensicPuzzleType,
  Incident,
  Motive,
  PrimaryEmotion,
  ThemePreset,
} from '../core/types';

export interface CharacterBlueprint {
  firstName: string;
  lastName: string;
  age: number;
  occupation: string;
  background: string;
  personality: string;
  speakingStyle: string;
  defaultEmotion: PrimaryEmotion;
  palette: { primary: string; secondary: string; accent: string };
  voicePitch: number;
}

export interface VenueBlueprint {
  preset: string;
  zone: string;
  name: string;
  description: string;
  ambientProfile: string;
}

export interface MotiveBlueprint {
  category: Motive['category'];
  titleFragment: string;
  summaryTemplate: string;
  reasoningTemplate: string;
  evidenceCategory: EvidenceCategory;
  evidenceName: string;
  puzzleType: ForensicPuzzleType;
  forensicFindings: string;
}

export interface CaseThemeBlueprint {
  id: string;
  titlePrefix: string;
  incidentType: Incident['incidentType'];
  causeOfDeath: string;
  anchorEvidenceName: string;
  anchorCategory: EvidenceCategory;
  anchorPuzzle: ForensicPuzzleType;
  anchorFinding: string;
  sceneTraceName: string;
  sceneTracePuzzle: ForensicPuzzleType;
  sceneTraceFinding: string;
  themePreset: ThemePreset;
}

export const SUSPECT_POOL: CharacterBlueprint[] = [
  {
    firstName: 'Julian',
    lastName: 'Mercer',
    age: 37,
    occupation: 'Senior Horologist',
    background: 'Managed estate restoration contracts for eight years before an audit was ordered.',
    personality: 'Meticulous, guarded, proud of technical precision.',
    speakingStyle: 'Measured cadence anchored in exact minutes and mechanical details.',
    defaultEmotion: 'guarded',
    palette: { primary: '#171D29', secondary: '#252C36', accent: '#B89B65' },
    voicePitch: 0.92,
  },
  {
    firstName: 'Clara',
    lastName: 'Rostova',
    age: 42,
    occupation: 'Collection Archivist',
    background: 'Cataloged private vaults across Vesper City while protecting family letters.',
    personality: 'Observant, anxious under pressure, fiercely discreet.',
    speakingStyle: 'Polished, literary phrasing punctuated by cautious pauses.',
    defaultEmotion: 'nervous',
    palette: { primary: '#261C24', secondary: '#101218', accent: '#D7BE91' },
    voicePitch: 1.09,
  },
  {
    firstName: 'Marcus',
    lastName: 'Bell',
    age: 49,
    occupation: 'Private Financier',
    background: 'Extended quiet high-interest credit lines to prominent Vesper patrons.',
    personality: 'Blunt, impatient, protective of private ledger arrangements.',
    speakingStyle: 'Clipped, transactional sentences.',
    defaultEmotion: 'defensive',
    palette: { primary: '#1E2128', secondary: '#111317', accent: '#8F303B' },
    voicePitch: 0.85,
  },
  {
    firstName: 'Nadia',
    lastName: 'Korsak',
    age: 33,
    occupation: 'Restoration Chemist',
    background: 'Supplied specialized pigments and trace solvents to the estate.',
    personality: 'Analytical, sharp-tongued, skeptical of authority.',
    speakingStyle: 'Crisp clinical terminology with dry understatement.',
    defaultEmotion: 'calculating',
    palette: { primary: '#142228', secondary: '#0C1216', accent: '#527D87' },
    voicePitch: 1.12,
  },
  {
    firstName: 'Victor',
    lastName: 'Sterling',
    age: 56,
    occupation: 'Estate Counsel',
    background: 'Drafted revised wills and trusteeships in the weeks prior to the incident.',
    personality: 'Formal, composed, quick to invoke privilege.',
    speakingStyle: 'Deliberate legalistic phrasing.',
    defaultEmotion: 'calm',
    palette: { primary: '#1D1A18', secondary: '#100F0E', accent: '#B89B65' },
    voicePitch: 0.81,
  },
  {
    firstName: 'Helena',
    lastName: 'Vane',
    age: 39,
    occupation: 'Night Concierge',
    background: 'Oversaw late-evening keycards and switchboard relays for the inner wing.',
    personality: 'Attentive, weary, quietly loyal to long-time guests.',
    speakingStyle: 'Low, hushed voice attentive to footsteps and doors.',
    defaultEmotion: 'guarded',
    palette: { primary: '#21242E', secondary: '#12141B', accent: '#969BA8' },
    voicePitch: 1.04,
  },
  {
    firstName: 'Arthur',
    lastName: 'Lowe',
    age: 45,
    occupation: 'Sound Engineer',
    background: 'Maintained private dictaphone relays and acoustic surveillance buffers.',
    personality: 'Restless, detail-obsessed, averse to eye contact.',
    speakingStyle: 'Fragmented thoughts interspersed with technical timecodes.',
    defaultEmotion: 'nervous',
    palette: { primary: '#1A2024', secondary: '#0E1215', accent: '#527D87' },
    voicePitch: 0.96,
  },
  {
    firstName: 'Evelyn',
    lastName: 'Cross',
    age: 31,
    occupation: 'Gallery Appraiser',
    background: 'Authenticated contested acquisitions and disputed provenance records.',
    personality: 'Poised, ambitious, visibly rattled when proven wrong.',
    speakingStyle: 'Articulate, poised statements that tighten under scrutiny.',
    defaultEmotion: 'calculating',
    palette: { primary: '#281C1E', secondary: '#140F10', accent: '#D7BE91' },
    voicePitch: 1.15,
  },
  {
    firstName: 'Soren',
    lastName: 'Lindqvist',
    age: 51,
    occupation: 'Rail Dispatcher',
    background: 'Coordinated private charter departures through the old terminal yard.',
    personality: 'Stoic, fatalistic, observant of midnight schedules.',
    speakingStyle: 'Sparse, direct statements anchored to bell schedules.',
    defaultEmotion: 'calm',
    palette: { primary: '#1B1F26', secondary: '#101218', accent: '#8F303B' },
    voicePitch: 0.83,
  },
  {
    firstName: 'Beatrice',
    lastName: 'Hale',
    age: 46,
    occupation: 'Private Secretary',
    background: 'Handled sealed correspondence and confidential calendar appointments.',
    personality: 'Devoted, tense, protective of locked desk drawers.',
    speakingStyle: 'Crisp, deferential tone concealing quiet anxiety.',
    defaultEmotion: 'defensive',
    palette: { primary: '#1E1D26', secondary: '#111016', accent: '#B89B65' },
    voicePitch: 1.06,
  },
];

export const VICTIM_POOL = [
  { name: 'Edmund Blackwood', age: 64, occupation: 'Chief Collector & Patron' },
  { name: 'Gabriel Thorne', age: 58, occupation: 'Syndicate Auditor' },
  { name: 'Lydia Moreau', age: 53, occupation: 'Gallery Director' },
  { name: 'henrik Lindholm', age: 61, occupation: 'Master Archivist' },
  { name: 'Valerie Ashworth', age: 55, occupation: 'Bureau Cryptographer' },
];

export const VENUE_BLUEPRINTS: VenueBlueprint[] = [
  {
    preset: 'study',
    zone: 'East Study',
    name: 'Private Study',
    description:
      'Timber-lined study bathed in amber desk lamp glow as rain streaks the tall window.',
    ambientProfile: 'clock_and_rain',
  },
  {
    preset: 'corporate',
    zone: 'Accounting Annex',
    name: 'Ledger Office',
    description:
      'Vaulted records office lined with brass filing cabinets and cold fluorescent strips.',
    ambientProfile: 'fluorescent_hum',
  },
  {
    preset: 'conservatory',
    zone: 'Glass Annex',
    name: 'Rain-Swept Conservatory',
    description: 'Iron-mullioned glasshouse overlooking wet stone pathways and storm drains.',
    ambientProfile: 'rain_window',
  },
  {
    preset: 'gallery',
    zone: 'Exhibition Hall',
    name: 'Silent Gallery Wing',
    description:
      'Shadowed exhibition corridor where spotlights catch empty pedestals and security sensors.',
    ambientProfile: 'exploration_drone',
  },
  {
    preset: 'hotel',
    zone: 'Upper Suite',
    name: 'Suite 407 Vestibule',
    description: 'Velvet-carpeted hotel corridor ending at a magnetically sealed suite door.',
    ambientProfile: 'fluorescent_hum',
  },
  {
    preset: 'rail_station',
    zone: 'Platform Annex',
    name: 'Signal Control Room',
    description: 'Drafty brick dispatch cabin humming with relay switches and timetable boards.',
    ambientProfile: 'rain_window',
  },
  {
    preset: 'archive',
    zone: 'Sub-Level Vault',
    name: 'Underground Archive',
    description: 'Subterranean concrete vault preserving cold case boxes and magnetic tape reels.',
    ambientProfile: 'exploration_drone',
  },
  {
    preset: 'alley',
    zone: 'Service Passage',
    name: 'Rain-Slick Courtyard',
    description:
      'Cobblestone service alley reflecting sodium streetlamps across standing rainwater.',
    ambientProfile: 'rain_window',
  },
];

export const MOTIVE_BLUEPRINTS: MotiveBlueprint[] = [
  {
    category: 'coverup',
    titleFragment: 'Audit Cover-Up',
    summaryTemplate: 'Concealing systematic falsification of provenance and inventory ledgers',
    reasoningTemplate:
      '{culprit} diverted high-value holdings for months; {victim} scheduled a morning audit that would expose forged sign-offs.',
    evidenceCategory: 'financial',
    evidenceName: 'UV-Annotated Ledger Sheet',
    puzzleType: 'uv_scan',
    forensicFindings:
      "Ultraviolet illumination uncovers erased asset transfers initialed with {culprit}'s private cipher.",
  },
  {
    category: 'blackmail',
    titleFragment: 'Silenced Blackmail',
    summaryTemplate: 'Stopping imminent exposure of a compromised archival dossier',
    reasoningTemplate:
      '{victim} uncovered sealed correspondence implicating {culprit} in an earlier cover-up and issued a midnight ultimatum.',
    evidenceCategory: 'document',
    evidenceName: 'Scorched Blackmail Memorandum',
    puzzleType: 'document_compare',
    forensicFindings:
      "Paper watermark alignment matches {culprit}'s personal stationery and references tonight's ultimatum.",
  },
  {
    category: 'inheritance',
    titleFragment: 'Contested Estate Codicil',
    summaryTemplate: 'Preventing execution of a revised trust excluding the suspect',
    reasoningTemplate:
      "{victim} drafted a signed codicil revoking {culprit}'s controlling share; destroying it required silencing {victim} before morning filing.",
    evidenceCategory: 'document',
    evidenceName: 'Draft Trust Codicil',
    puzzleType: 'cipher',
    forensicFindings:
      'Decoded marginalia confirms {culprit} stood to lose total estate control at 09:00 tomorrow.',
  },
  {
    category: 'revenge',
    titleFragment: 'Retaliation Over Ruined Career',
    summaryTemplate: 'Settling a decade-old professional betrayal suppressed in Bureau records',
    reasoningTemplate:
      "{culprit} discovered {victim} authored the sealed testimony that destroyed their earlier career and staged tonight's confrontation.",
    evidenceCategory: 'audio',
    evidenceName: 'Spliced Dictaphone Tape',
    puzzleType: 'audio_spectrum',
    forensicFindings:
      "Spectral alignment restores a deleted confrontation capturing {culprit}'s voice minutes before the incident.",
  },
  {
    category: 'financial',
    titleFragment: 'Embezzled Escrow Transfer',
    summaryTemplate: 'Covering an unauthorized midnight wire before bank reconciliation',
    reasoningTemplate:
      '{culprit} faced immediate insolvency after unauthorized escrow draws; {victim} refused to countersign the cover transfer.',
    evidenceCategory: 'digital',
    evidenceName: 'Encrypted Transfer Slip',
    puzzleType: 'cipher',
    forensicFindings: 'Cipher key decodes an outbound routing code registered solely to {culprit}.',
  },
];

export const CASE_THEME_BLUEPRINTS: CaseThemeBlueprint[] = [
  {
    id: 'clockwork',
    titlePrefix: 'The Broken Chime',
    incidentType: 'homicide',
    causeOfDeath: 'Blunt force trauma delivered with a brass counterweight',
    anchorEvidenceName: 'Tampered Mechanism Log',
    anchorCategory: 'forensic',
    anchorPuzzle: 'timeline_align',
    anchorFinding:
      'Mechanical stress fractures prove the timepiece stopped at 22:18 before hands were forced to 22:45.',
    sceneTraceName: 'Oil-Stained Cufflink',
    sceneTracePuzzle: 'chemical_trace',
    sceneTraceFinding:
      'Spectrometry matches lubricant residue on the clasp to the primary crime scene fixture.',
    themePreset: 'midnight-noir',
  },
  {
    id: 'telephone',
    titlePrefix: 'The Midnight Signal',
    incidentType: 'homicide',
    causeOfDeath: 'Strangulation masked as an accidental fall in the corridor',
    anchorEvidenceName: 'Switchboard Relay Strip',
    anchorCategory: 'audio',
    anchorPuzzle: 'audio_spectrum',
    anchorFinding:
      'Acoustic notch analysis proves the 22:45 call was pre-recorded while the real struggle occurred at 22:16.',
    sceneTraceName: 'Keycard Latch Fragment',
    sceneTracePuzzle: 'fingerprint',
    sceneTraceFinding:
      'Ridge alignment on the snapped polymer strip belongs solely to the culprit.',
    themePreset: 'crimson-incident',
  },
  {
    id: 'gallery',
    titlePrefix: 'The Varnished Lie',
    incidentType: 'poisoning',
    causeOfDeath: 'Aerosolized toxin concealed inside a restoration atomizer',
    anchorEvidenceName: 'Shattered Decanter Seal',
    anchorCategory: 'biological',
    anchorPuzzle: 'chemical_trace',
    anchorFinding:
      "Reagent peaks date toxin dispersion to 22:18, disproving the suspect's 22:45 witness claim.",
    sceneTraceName: 'Smudged Gallery Pass',
    sceneTracePuzzle: 'fingerprint',
    sceneTraceFinding:
      'Latent print lifting confirms unauthorized entry through the locked service hatch.',
    themePreset: 'archive',
  },
  {
    id: 'winter',
    titlePrefix: 'Frost on Platform Four',
    incidentType: 'sabotage',
    causeOfDeath: 'Targeted asphyxiation inside a locked signal cabin',
    anchorEvidenceName: 'Signal Box Punch Tape',
    anchorCategory: 'forensic',
    anchorPuzzle: 'timeline_align',
    anchorFinding:
      'Relay perforation spacing confirms manual override occurred at 22:19, not 22:50.',
    sceneTraceName: 'Frosted Brass Token',
    sceneTracePuzzle: 'uv_scan',
    sceneTraceFinding:
      "UV dye trace transfers cleanly from the cabin latch to the culprit's pocketed token.",
    themePreset: 'winter-silence',
  },
];

export const DIFFICULTY_SCALING: Record<
  DifficultyLevel,
  {
    suspectCount: number;
    locationCount: number;
    redHerringCount: number;
    includeCorroboration: boolean;
  }
> = {
  standard: { suspectCount: 4, locationCount: 3, redHerringCount: 1, includeCorroboration: false },
  detective: { suspectCount: 5, locationCount: 4, redHerringCount: 1, includeCorroboration: true },
  inspector: { suspectCount: 7, locationCount: 5, redHerringCount: 1, includeCorroboration: true },
  mastermind: { suspectCount: 8, locationCount: 6, redHerringCount: 2, includeCorroboration: true },
};
