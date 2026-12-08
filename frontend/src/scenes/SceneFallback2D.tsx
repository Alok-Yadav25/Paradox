import { Camera, Compass, Eye, Lock, Search, Sparkles } from 'lucide-react';
import type { Character, Location, ThemePreset } from '../game/core/types';
import { CharacterPortrait2D } from '../characters/CharacterPortrait2D';
import { resolveCityPreset } from './sceneHotspots';
import type { SceneHotspot, SceneId } from './types';

export interface SceneFallback2DProps {
  sceneId: SceneId;
  location?: Location | null;
  hotspots: SceneHotspot[];
  activeHotspotId?: string | null;
  onSelectHotspot: (hotspot: SceneHotspot) => void;
  onNavigateLocation?: (locationId: string) => void;
  suspect?: Character | null;
  observationAssist?: boolean;
  themePreset?: ThemePreset;
  photoMode?: boolean;
  onCapturePhoto?: (dataUrl: string | null) => void;
  reason?: 'webgl_unavailable' | 'manual_2d';
  className?: string;
}

const THEME_ACCENT: Record<ThemePreset, { accent: string; secondary: string; bg: string }> = {
  'midnight-noir': { accent: '#b89b65', secondary: '#527d87', bg: '#0a0b0f' },
  'crimson-incident': { accent: '#c48a5e', secondary: '#8f303b', bg: '#0b080a' },
  'winter-silence': { accent: '#8ab3bd', secondary: '#527d87', bg: '#090c11' },
  archive: { accent: '#c4a46a', secondary: '#73654e', bg: '#0d0b09' },
  'high-contrast': { accent: '#f2d680', secondary: '#6ad2e6', bg: '#000000' },
};

function renderSceneBackdropSvg(
  sceneId: SceneId,
  location: Location | null | undefined,
  accent: string,
  secondary: string,
  suspect: Character | null | undefined,
) {
  const cityPreset = resolveCityPreset(location);

  if (sceneId === 'hero_desk') {
    return (
      <svg
        viewBox="0 0 800 450"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="heroLampGlow" cx="38%" cy="46%" r="48%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.34" />
            <stop offset="100%" stopColor="#0a0b0f" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="800" height="450" fill="#0a0b0f" />
        {/* Rain window overlooking Vesper City skyline */}
        <rect
          x="260"
          y="34"
          width="320"
          height="215"
          fill="#0e1420"
          stroke="#252c36"
          strokeWidth="4"
        />
        {[285, 315, 348, 390, 428, 470, 508, 540].map((x, idx) => (
          <rect
            key={x}
            x={x}
            y={120 + ((idx * 19) % 55)}
            width={22 + (idx % 3) * 8}
            height={128 - ((idx * 19) % 55)}
            fill="#171d29"
          />
        ))}
        {/* Shimmering city windows */}
        {[300, 360, 435, 515].map((x, idx) => (
          <circle key={x} cx={x} cy={175 + (idx % 2) * 18} r="2.2" fill={accent} opacity="0.7" />
        ))}
        {/* Rain streaks */}
        {[280, 320, 365, 410, 455, 500, 545].map((x, idx) => (
          <line
            key={x}
            x1={x}
            y1={42 + idx * 5}
            x2={x - 10}
            y2={236}
            stroke={secondary}
            strokeOpacity="0.28"
            strokeWidth="1.2"
          />
        ))}
        {/* Corkboard left */}
        <rect
          x="40"
          y="65"
          width="165"
          height="145"
          fill="#171d29"
          stroke={accent}
          strokeOpacity="0.45"
        />
        <line x1="70" y1="100" x2="170" y2="150" stroke="#8f303b" strokeWidth="1.5" />
        <line x1="165" y1="95" x2="90" y2="175" stroke="#8f303b" strokeWidth="1.2" />
        {/* Walnut Desk */}
        <polygon
          points="60,290 740,290 795,450 5,450"
          fill="#16100d"
          stroke="#2f2219"
          strokeWidth="2"
        />
        <rect width="800" height="450" fill="url(#heroLampGlow)" />
        {/* Banker's Lamp */}
        <path d="M 190 220 L 250 220 L 238 195 L 202 195 Z" fill={accent} opacity="0.85" />
        <rect x="216" y="220" width="8" height="72" fill="#9c804e" />
        {/* Dossier & Clock */}
        <rect
          x="330"
          y="315"
          width="115"
          height="82"
          rx="3"
          fill="#231c18"
          stroke={accent}
          strokeWidth="1.5"
        />
        <circle cx="600" cy="260" r="28" fill="#141821" stroke={accent} strokeWidth="2" />
        <line x1="600" y1="260" x2="600" y2="242" stroke="#e9e3d8" strokeWidth="2" />
        <line x1="600" y1="260" x2="615" y2="260" stroke={accent} strokeWidth="1.5" />
      </svg>
    );
  }

  if (sceneId === 'interrogation_room') {
    return (
      <div className="relative flex h-full w-full flex-col items-center justify-center bg-[#0a0b0f] px-4 py-6">
        {/* Two-way mirror */}
        <div
          className="mb-4 h-24 w-3/4 max-w-md rounded border border-[#527d87]/50 bg-[#132029]/70 shadow-inner"
          aria-hidden="true"
        />
        <div className="flex flex-col items-center gap-2">
          <CharacterPortrait2D character={suspect} size={132} />
          {suspect && (
            <span className="font-display text-sm tracking-wider text-[#d7be91]">
              {suspect.name} — {suspect.occupation}
            </span>
          )}
        </div>
        {/* Steel interrogation table */}
        <div className="mt-4 h-12 w-full max-w-lg rounded-t border-t-2 border-[#527d87]/40 bg-[#171d29]" />
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 800 450"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
      aria-hidden="true"
    >
      <rect width="800" height="450" fill="#0a0b0f" />
      <rect x="0" y="295" width="800" height="155" fill="#101218" />
      <line x1="0" y1="295" x2="800" y2="295" stroke="#252c36" strokeWidth="2" />

      {sceneId === 'mansion_study' && (
        <g>
          {/* Grandfather Clock */}
          <rect
            x="125"
            y="75"
            width="76"
            height="225"
            fill="#1c1512"
            stroke={accent}
            strokeWidth="1.5"
          />
          <circle cx="163" cy="116" r="24" fill="#e9e3d8" opacity="0.9" />
          {/* Tall Study Window */}
          <rect
            x="340"
            y="45"
            width="150"
            height="190"
            fill="#0d1521"
            stroke="#2c3442"
            strokeWidth="3"
          />
          {/* Portrait & Safe */}
          <rect
            x="545"
            y="95"
            width="90"
            height="110"
            fill="#171d29"
            stroke={accent}
            strokeWidth="2"
          />
          {/* Mahogany Desk */}
          <rect
            x="295"
            y="255"
            width="230"
            height="75"
            fill="#211611"
            stroke={accent}
            strokeOpacity="0.5"
          />
        </g>
      )}

      {sceneId === 'forensic_lab' && (
        <g>
          {/* UV Examination Table */}
          <rect
            x="250"
            y="235"
            width="300"
            height="80"
            fill="#131b26"
            stroke="#527d87"
            strokeWidth="2"
          />
          <rect x="270" y="242" width="260" height="16" fill="#527d87" fillOpacity="0.35" />
          {/* Specimen cabinets */}
          <rect
            x="75"
            y="100"
            width="120"
            height="195"
            fill="#171d29"
            stroke="#252c36"
            strokeWidth="2"
          />
          <rect
            x="605"
            y="100"
            width="120"
            height="195"
            fill="#171d29"
            stroke="#252c36"
            strokeWidth="2"
          />
        </g>
      )}

      {sceneId === 'bureau_hq' && (
        <g>
          <rect
            x="90"
            y="85"
            width="130"
            height="210"
            fill="#171d29"
            stroke="#252c36"
            strokeWidth="2"
          />
          <rect
            x="280"
            y="245"
            width="240"
            height="75"
            fill="#1b1512"
            stroke={accent}
            strokeWidth="1.5"
          />
          <rect
            x="560"
            y="75"
            width="155"
            height="135"
            fill="#101520"
            stroke={secondary}
            strokeWidth="2"
          />
        </g>
      )}

      {sceneId === 'city_location' && (
        <g>
          <text
            x="400"
            y="88"
            textAnchor="middle"
            fill={accent}
            fontSize="16"
            letterSpacing="4"
            opacity="0.7"
          >
            {cityPreset.replace('_', ' ').toUpperCase()}
          </text>
          <rect
            x="180"
            y="125"
            width="440"
            height="170"
            fill="#121722"
            stroke={secondary}
            strokeOpacity="0.45"
          />
        </g>
      )}
    </svg>
  );
}

export function SceneFallback2D({
  sceneId,
  location = null,
  hotspots,
  activeHotspotId = null,
  onSelectHotspot,
  onNavigateLocation,
  suspect = null,
  observationAssist = false,
  themePreset = 'midnight-noir',
  photoMode = false,
  onCapturePhoto,
  reason = 'webgl_unavailable',
  className = '',
}: SceneFallback2DProps) {
  const palette = THEME_ACCENT[themePreset] ?? THEME_ACCENT['midnight-noir'];
  const stageSpots = hotspots.filter((h) => h.category !== 'navigation');
  const navigationSpots = hotspots.filter((h) => h.category === 'navigation');

  return (
    <div
      data-testid="scene-fallback-2d"
      data-scene-id={sceneId}
      data-fallback-reason={reason}
      className={`relative flex h-full min-h-[340px] w-full flex-col overflow-hidden rounded-lg border border-[#252c36] bg-[#0a0b0f] ${className}`}
    >
      {/* Top atmospheric label */}
      {!photoMode && (
        <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#252c36]/80 bg-[#0a0b0f]/85 px-3 py-2 text-xs">
          <div className="flex items-center gap-2">
            <Compass className="h-3.5 w-3.5 text-[#b89b65]" aria-hidden="true" />
            <span className="font-display tracking-wider text-[#e9e3d8]">
              {location?.name ?? sceneId.replace('_', ' ').toUpperCase()}
            </span>
            <span className="rounded border border-[#252c36] bg-[#171d29] px-1.5 py-0.5 font-mono-code text-[10px] text-[#969ba8]">
              2D Tactical View
            </span>
          </div>

          <div className="flex items-center gap-2">
            {observationAssist && (
              <span className="inline-flex items-center gap-1 rounded border border-[#d7be91]/50 bg-[#b89b65]/20 px-2 py-0.5 text-[11px] text-[#d7be91]">
                <Eye className="h-3 w-3" aria-hidden="true" />
                Observation Assist Active
              </span>
            )}
            {onCapturePhoto && (
              <button
                type="button"
                onClick={() => onCapturePhoto(null)}
                aria-label="Capture Scene Snapshot"
                className="inline-flex items-center gap-1 rounded border border-[#252c36] bg-[#171d29] px-2 py-0.5 text-[11px] text-[#e9e3d8] hover:border-[#b89b65]"
              >
                <Camera className="h-3 w-3" aria-hidden="true" />
                Capture
              </button>
            )}
          </div>
        </div>
      )}

      {/* Interactive 2D Stage */}
      <div data-scene-backdrop className="relative flex-1 overflow-hidden">
        {renderSceneBackdropSvg(sceneId, location, palette.accent, palette.secondary, suspect)}

        {/* Positioned Hotspot Pins */}
        <div className="absolute inset-0">
          {stageSpots.map((spot) => {
            const isSelected = activeHotspotId === spot.id;
            const highlightClass = observationAssist
              ? 'ring-2 ring-[#d7be91] shadow-[0_0_16px_rgba(215,190,145,0.45)]'
              : '';

            return (
              <button
                key={spot.id}
                type="button"
                data-hotspot-id={spot.id}
                data-observation-highlighted={observationAssist ? 'true' : 'false'}
                aria-label={`${spot.label}${spot.locked ? ' (Locked)' : spot.inspected ? ' (Inspected)' : ''}`}
                aria-pressed={isSelected}
                onClick={() => {
                  if (
                    spot.category === 'navigation' &&
                    spot.targetLocationId &&
                    onNavigateLocation &&
                    !spot.locked
                  ) {
                    onNavigateLocation(spot.targetLocationId);
                    return;
                  }
                  onSelectHotspot(spot);
                }}
                style={{
                  left: `${spot.fallbackPos.x}%`,
                  top: `${spot.fallbackPos.y}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className={`group absolute flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  spot.locked
                    ? 'border-[#8f303b]/70 bg-[#171d29]/95 text-[#e9e3d8]/80'
                    : isSelected
                      ? 'border-[#d7be91] bg-[#b89b65]/25 text-[#fff0b3]'
                      : spot.inspected
                        ? 'border-[#5d8a6b]/70 bg-[#101218]/92 text-[#d7be91]'
                        : 'border-[#b89b65]/65 bg-[#101218]/92 text-[#e9e3d8] hover:border-[#d7be91]'
                } ${highlightClass}`}
              >
                {spot.locked ? (
                  <Lock className="h-3 w-3 text-[#8f303b]" aria-hidden="true" />
                ) : spot.category === 'evidence' ? (
                  <Sparkles className="h-3 w-3 text-[#d7be91]" aria-hidden="true" />
                ) : (
                  <Search className="h-3 w-3 text-[#527d87]" aria-hidden="true" />
                )}
                <span className="max-w-[140px] truncate">{spot.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Location Navigation Footer */}
      {!photoMode && navigationSpots.length > 0 && onNavigateLocation && (
        <div className="z-10 flex flex-wrap items-center gap-2 border-t border-[#252c36]/80 bg-[#101218]/95 px-3 py-2">
          <span className="font-mono-code text-[10px] uppercase tracking-widest text-[#969ba8]">
            Exits:
          </span>
          {navigationSpots.map((nav) => (
            <button
              key={nav.id}
              type="button"
              disabled={nav.locked}
              onClick={() => nav.targetLocationId && onNavigateLocation(nav.targetLocationId)}
              className="rounded border border-[#252c36] bg-[#171d29] px-2.5 py-1 text-xs text-[#e9e3d8] hover:border-[#527d87] disabled:opacity-45"
            >
              {nav.label}
              {nav.locked ? ' (Locked)' : ''}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
