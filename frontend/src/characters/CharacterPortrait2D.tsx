import type { Character, SuggestedExpression } from '../game/core/types';
import { inferOutfitSilhouette, type OutfitSilhouette } from './characterAnimation';

export interface CharacterPortrait2DProps {
  character?: Character | null;
  silhouette?: OutfitSilhouette;
  expression?: SuggestedExpression;
  size?: number;
  className?: string;
}

export function CharacterPortrait2D({
  character,
  silhouette,
  expression = 'neutral',
  size = 120,
  className = '',
}: CharacterPortrait2DProps) {
  const palette = character?.outfitPalette ?? {
    primary: '#171D29',
    secondary: '#252C36',
    accent: '#B89B65',
  };
  const resolvedSilhouette = silhouette ?? inferOutfitSilhouette(character);
  const name = character?.name ?? 'Suspect';

  const browOffset = expression === 'frown' || expression === 'clenched' ? 2 : -1;
  const mouthPath =
    expression === 'relieved' || expression === 'smirk'
      ? 'M 52 58 Q 60 63 68 58'
      : expression === 'frown' || expression === 'trembling'
        ? 'M 52 60 Q 60 55 68 60'
        : 'M 52 59 L 68 59';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={`${name} portrait (${resolvedSilhouette.replace('_', ' ')})`}
      className={className}
    >
      <defs>
        <radialGradient id={`halo-${character?.id ?? 'default'}`} cx="50%" cy="38%" r="55%">
          <stop offset="0%" stopColor={palette.accent} stopOpacity="0.24" />
          <stop offset="100%" stopColor="#0a0b0f" stopOpacity="0.95" />
        </radialGradient>
      </defs>

      <rect width="120" height="120" rx="8" fill={`url(#halo-${character?.id ?? 'default'})`} />

      {/* Shoulders & Outfit Silhouette */}
      <path
        d="M 20 120 L 26 84 Q 42 74 60 74 Q 78 74 94 84 L 100 120 Z"
        fill={palette.primary}
        stroke={palette.accent}
        strokeWidth="1.2"
        strokeOpacity="0.55"
      />

      {/* Shirt Collar V */}
      <polygon points="48,75 60,96 72,75" fill="#e9e3d8" opacity="0.88" />

      {resolvedSilhouette === 'clockmaker_vest' && (
        <path d="M 60 95 Q 72 106 82 99" fill="none" stroke={palette.accent} strokeWidth="2" />
      )}
      {resolvedSilhouette === 'trench_coat' && (
        <path
          d="M 38 74 L 46 62 L 74 62 L 82 74"
          fill={palette.secondary}
          stroke={palette.accent}
          strokeWidth="1"
        />
      )}
      {resolvedSilhouette === 'gallery_blazer' && (
        <path d="M 46 75 L 55 110 L 62 110 L 54 75 Z" fill={palette.accent} opacity="0.85" />
      )}
      {resolvedSilhouette === 'tailored_suit' && (
        <polygon points="57,76 63,76 62,108 58,108" fill={palette.accent} />
      )}

      {/* Neck & Head */}
      <rect x="53" y="62" width="14" height="16" rx="4" fill="#c8b49b" />
      <path
        d="M 42 36 Q 42 22 60 22 Q 78 22 78 36 L 76 54 Q 74 68 60 68 Q 46 68 44 54 Z"
        fill="#c8b49b"
      />

      {/* Hair / Fedora */}
      <path
        d="M 41 36 Q 43 18 60 18 Q 77 18 79 36 Q 70 28 60 28 Q 50 28 41 36 Z"
        fill={palette.secondary}
      />
      {resolvedSilhouette === 'trench_coat' && (
        <g>
          <ellipse
            cx="60"
            cy="24"
            rx="26"
            ry="4"
            fill={palette.secondary}
            stroke={palette.accent}
            strokeWidth="0.8"
          />
          <path d="M 44 23 L 48 11 L 72 11 L 76 23 Z" fill={palette.secondary} />
        </g>
      )}

      {/* Eyes & Brows */}
      <line
        x1="47"
        y1={39 + browOffset}
        x2="56"
        y2={40 - browOffset}
        stroke={palette.secondary}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1="64"
        y1={40 - browOffset}
        x2="73"
        y2={39 + browOffset}
        stroke={palette.secondary}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <ellipse
        cx={expression === 'averted_gaze' ? 54 : 52}
        cy="45"
        rx="3.2"
        ry={expression === 'wide_eyed' ? 3.2 : 1.8}
        fill="#101218"
      />
      <ellipse
        cx={expression === 'averted_gaze' ? 70 : 68}
        cy="45"
        rx="3.2"
        ry={expression === 'wide_eyed' ? 3.2 : 1.8}
        fill="#101218"
      />

      {/* Mouth */}
      <path d={mouthPath} fill="none" stroke="#7a4c47" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
