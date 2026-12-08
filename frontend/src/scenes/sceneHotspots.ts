import type { GroundTruth, Location } from '../game/core/types';
import type { CityScenePreset, SceneHotspot, SceneId } from './types';

export function resolveCityPreset(location?: Location | null): CityScenePreset {
  const raw =
    `${location?.scenePreset ?? ''} ${location?.zone ?? ''} ${location?.name ?? ''}`.toLowerCase();

  if (raw.includes('workshop') || raw.includes('horology') || raw.includes('bench'))
    return 'workshop';
  if (raw.includes('hotel') || raw.includes('407') || raw.includes('suite')) return 'luxury_hotel';
  if (raw.includes('rail') || raw.includes('station') || raw.includes('platform'))
    return 'railway_station';
  if (raw.includes('gallery') || raw.includes('museum') || raw.includes('exhibit'))
    return 'art_gallery';
  if (raw.includes('office') || raw.includes('corp') || raw.includes('boardroom'))
    return 'corporate_office';
  if (
    raw.includes('alley') ||
    raw.includes('street') ||
    raw.includes('dock') ||
    raw.includes('courtyard')
  )
    return 'rain_alley';
  if (raw.includes('archive') || raw.includes('vault') || raw.includes('underground'))
    return 'underground_archive';
  if (raw.includes('conservatory') || raw.includes('glasshouse') || raw.includes('garden'))
    return 'conservatory';

  return 'rain_alley';
}

export function resolveSceneIdForLocation(location?: Location | null): SceneId {
  if (!location) return 'hero_desk';
  const raw = `${location.scenePreset ?? ''} ${location.id} ${location.name}`.toLowerCase();

  if (raw.includes('study') || raw.includes('mansion')) return 'mansion_study';
  if (raw.includes('interrogat')) return 'interrogation_room';
  if (raw.includes('lab') || raw.includes('forensic')) return 'forensic_lab';
  if (raw.includes('bureau') || raw.includes('hq')) return 'bureau_hq';
  return 'city_location';
}

const KNOWN_HOTSPOT_POSITIONS: Record<
  string,
  { pos: [number, number, number]; fallback: { x: number; y: number } }
> = {
  hs_grandfather_clock: { pos: [-1.75, 1.35, -1.65], fallback: { x: 22, y: 42 } },
  hs_study_desk: { pos: [0.15, 0.92, -0.35], fallback: { x: 52, y: 64 } },
  hs_workbench_drawer: { pos: [-0.85, 0.88, -0.4], fallback: { x: 34, y: 66 } },
  hs_garden_door: { pos: [1.55, 1.1, -1.5], fallback: { x: 76, y: 52 } },
  hs_potting_bench: { pos: [-0.95, 0.78, -0.6], fallback: { x: 30, y: 70 } },
};

const DEFAULT_SCENE_HOTSPOTS: Record<SceneId, SceneHotspot[]> = {
  hero_desk: [
    {
      id: 'hs_hero_case_file',
      label: 'Sealed Case Dossier',
      description: 'Inspect the wax-sealed PARADOX investigation dossier on the blotter.',
      category: 'inspectable',
      position: [-0.12, 0.84, 0.16],
      fallbackPos: { x: 46, y: 68 },
    },
    {
      id: 'hs_hero_photos',
      label: 'Crime Scene Photographs',
      description: 'Scattered silver-gelatin prints taken under midnight rain.',
      category: 'inspectable',
      position: [0.42, 0.84, 0.24],
      fallbackPos: { x: 64, y: 72 },
    },
    {
      id: 'hs_hero_clock',
      label: 'Analog Desk Clock',
      description: 'Brass escapement clock marking the critical midnight window.',
      category: 'inspectable',
      position: [0.85, 0.95, -0.25],
      fallbackPos: { x: 75, y: 54 },
    },
    {
      id: 'hs_hero_corkboard',
      label: 'Evidence Corkboard',
      description: 'Pinned suspects, red threads, and unresolved contradictions.',
      category: 'inspectable',
      position: [-1.55, 1.48, -0.95],
      fallbackPos: { x: 18, y: 36 },
    },
  ],
  bureau_hq: [
    {
      id: 'hs_bureau_archive',
      label: 'Cold Case Filing Cabinets',
      description: 'Locked mahogany drawers holding unsolved Vesper City dossiers.',
      category: 'inspectable',
      position: [-1.65, 1.2, -1.3],
      fallbackPos: { x: 20, y: 46 },
    },
    {
      id: 'hs_bureau_desk',
      label: 'Lead Detective Terminal',
      description: 'Dispatch log, case files, and municipal access records.',
      category: 'inspectable',
      position: [0.1, 0.9, -0.25],
      fallbackPos: { x: 50, y: 65 },
    },
    {
      id: 'hs_bureau_board',
      label: 'Vesper City Case Map',
      description: 'District connections and active investigation markers.',
      category: 'inspectable',
      position: [1.45, 1.45, -1.45],
      fallbackPos: { x: 78, y: 38 },
    },
  ],
  mansion_study: [
    {
      id: 'hs_study_desk_drawer',
      label: 'Mahogany Desk Drawer',
      description: 'Toggle drawer open to examine blotter papers and hidden keys.',
      category: 'inspectable',
      position: [0.25, 0.72, -0.15],
      fallbackPos: { x: 54, y: 68 },
    },
    {
      id: 'hs_study_wall_safe',
      label: 'Concealed Wall Safe',
      description: 'Steel dial safe tucked behind the east portrait frame.',
      category: 'inspectable',
      position: [1.35, 1.48, -1.88],
      fallbackPos: { x: 74, y: 36 },
    },
    {
      id: 'hs_study_portraits',
      label: 'Framed Family Portraits',
      description: 'Oil portrait mounted on hinged brass brackets.',
      category: 'inspectable',
      position: [-0.85, 1.58, -1.92],
      fallbackPos: { x: 34, y: 32 },
    },
    {
      id: 'hs_study_ledger',
      label: 'Estate Ledger & Papers',
      description: 'Handwritten accounts left open beside the brass inkwell.',
      category: 'inspectable',
      position: [-0.24, 0.85, -0.32],
      fallbackPos: { x: 44, y: 60 },
    },
    {
      id: 'hs_study_fireplace',
      label: 'Stone Fireplace',
      description: 'Charred paper edges and faint warmth in the grate.',
      category: 'inspectable',
      position: [-1.9, 0.78, -0.55],
      fallbackPos: { x: 14, y: 58 },
    },
    {
      id: 'hs_study_window',
      label: 'Rain-Streaked Tall Window',
      description: 'Overlooks the conservatory path and wet estate flagstones.',
      category: 'inspectable',
      position: [0.35, 1.55, -1.95],
      fallbackPos: { x: 54, y: 30 },
    },
  ],
  interrogation_room: [
    {
      id: 'hs_interrogation_suspect',
      label: 'Suspect Demeanor',
      description: 'Observe posture shifts, gaze direction, and composure cues.',
      category: 'character',
      position: [0, 1.32, -0.85],
      fallbackPos: { x: 50, y: 44 },
    },
    {
      id: 'hs_interrogation_evidence',
      label: 'Table Evidence File',
      description: 'Physical dossier and cassette deck placed between chairs.',
      category: 'inspectable',
      position: [-0.15, 0.82, 0.05],
      fallbackPos: { x: 46, y: 74 },
    },
    {
      id: 'hs_interrogation_mirror',
      label: 'Two-Way Observation Glass',
      description: 'Reflective tinted glass overlooking the observation booth.',
      category: 'inspectable',
      position: [0, 1.65, -2.15],
      fallbackPos: { x: 50, y: 20 },
    },
  ],
  forensic_lab: [
    {
      id: 'hs_lab_uv_table',
      label: 'UV Examination Bench',
      description: '365nm ultraviolet lamp revealing bleached ink & latent traces.',
      category: 'inspectable',
      position: [0, 0.94, -0.2],
      fallbackPos: { x: 50, y: 62 },
    },
    {
      id: 'hs_lab_microscope',
      label: 'Optical & Chemical Station',
      description: 'Spectrometry vials and comparative fiber stage.',
      category: 'inspectable',
      position: [-1.25, 1.05, -0.75],
      fallbackPos: { x: 26, y: 54 },
    },
    {
      id: 'hs_lab_audio_rack',
      label: 'Magnetic Tape & Digital Console',
      description: 'Oscilloscope waveform analyzer and keycard reader.',
      category: 'inspectable',
      position: [1.3, 1.15, -0.8],
      fallbackPos: { x: 76, y: 48 },
    },
  ],
  city_location: [
    {
      id: 'hs_city_focal',
      label: 'Primary Scene Anchor',
      description: 'Examine the central physical trace at this location.',
      category: 'inspectable',
      position: [0, 0.95, -0.55],
      fallbackPos: { x: 50, y: 60 },
    },
    {
      id: 'hs_city_perimeter',
      label: 'Entry & Alibi Point',
      description: 'Inspect entry threshold, sightlines, and rain traces.',
      category: 'inspectable',
      position: [1.45, 1.15, -1.25],
      fallbackPos: { x: 76, y: 48 },
    },
  ],
};

export interface BuildHotspotsOptions {
  sceneId: SceneId;
  activeCase?: GroundTruth | null;
  location?: Location | null;
  discoveredEvidenceIds?: readonly string[];
  inspectedEvidenceIds?: readonly string[];
  unlockedLocationIds?: readonly string[];
  interactiveStates?: Record<string, 'closed' | 'open' | 'active'>;
}

export function buildHotspotsForScene({
  sceneId,
  activeCase,
  location,
  discoveredEvidenceIds = [],
  inspectedEvidenceIds = [],
  unlockedLocationIds = [],
  interactiveStates = {},
}: BuildHotspotsOptions): SceneHotspot[] {
  const discoveredSet = new Set(discoveredEvidenceIds);
  const inspectedSet = new Set(inspectedEvidenceIds);
  const unlockedSet = new Set(unlockedLocationIds);

  const result: SceneHotspot[] = [];
  const usedIds = new Set<string>();

  // 1. Add evidence hotspots for the active location
  if (activeCase && location) {
    const locEvidence = activeCase.evidence.filter((ev) => ev.locationId === location.id);
    locEvidence.forEach((ev, idx) => {
      const reqEv = ev.discoveryCondition.requiredEvidenceIds ?? [];
      const isLocked =
        ev.discoveryCondition.type === 'unlock' && reqEv.some((id) => !discoveredSet.has(id));
      const hotspotKey = ev.discoveryCondition.hotspotId ?? ev.id;
      const mapped = KNOWN_HOTSPOT_POSITIONS[hotspotKey];

      const angle = (idx / Math.max(1, locEvidence.length)) * Math.PI * 0.9 - Math.PI * 0.45;
      const fallbackPos = mapped?.fallback ?? {
        x: Math.round(28 + ((idx * 24) % 52)),
        y: Math.round(52 + (idx % 2 === 0 ? 12 : -8)),
      };
      const position: [number, number, number] = mapped?.pos ?? [
        Number((Math.sin(angle) * 1.45).toFixed(2)),
        0.92,
        Number((-0.65 - Math.cos(angle) * 0.45).toFixed(2)),
      ];

      usedIds.add(hotspotKey);
      result.push({
        id: hotspotKey,
        label: ev.name,
        description: ev.description,
        category: 'evidence',
        position,
        fallbackPos,
        evidenceId: ev.id,
        discovered: discoveredSet.has(ev.id),
        inspected: inspectedSet.has(ev.id),
        locked: isLocked,
        interactiveState: interactiveStates[hotspotKey] ?? 'closed',
      });
    });

    // 2. Add connected navigation hotspots
    location.connectedLocationIds.forEach((targetId, idx) => {
      const targetLoc = activeCase.locations.find((l) => l.id === targetId);
      if (!targetLoc) return;
      const isUnlocked = targetLoc.unlockedByDefault || unlockedSet.has(targetLoc.id);
      const navId = `nav_${targetLoc.id}`;
      usedIds.add(navId);
      result.push({
        id: navId,
        label: `Go to ${targetLoc.name}`,
        description: isUnlocked ? targetLoc.description : 'Locked — requires key or clue.',
        category: 'navigation',
        position: [idx % 2 === 0 ? -2.15 : 2.15, 1.25, -0.35 - idx * 0.4],
        fallbackPos: { x: idx % 2 === 0 ? 10 : 90, y: 45 },
        targetLocationId: targetLoc.id,
        locked: !isUnlocked,
      });
    });
  }

  // 3. Add default interactive scene props (excluding duplicates)
  const defaults = DEFAULT_SCENE_HOTSPOTS[sceneId] ?? [];
  for (const spot of defaults) {
    if (usedIds.has(spot.id)) continue;
    result.push({
      ...spot,
      interactiveState: interactiveStates[spot.id] ?? spot.interactiveState ?? 'closed',
    });
  }

  return result;
}
