import { useState, type CSSProperties, type ReactNode, type SVGProps } from 'react';
import { assetUrl } from './assetUrl';
import type { AbilityId, AgeId, UnitClass } from '../game/types';

type IconProps = SVGProps<SVGSVGElement> & { size?: number | string };

function Svg({ size = '1em', children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}



interface RenderedIconProps {
  size?: number | string;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

/** A Blender-rendered resource icon (scripts/assets/build_icons.py), sized like a glyph. */
function Rendered({ name, size = '1em', className, style, title }: RenderedIconProps & { name: string }) {
  const dim = typeof size === 'number' ? `${size}px` : size;
  return (
    <img
      src={assetUrl(`assets/ui/icons/${name}.webp`)}
      alt={title ?? ''}
      aria-hidden={title ? undefined : true}
      draggable={false}
      className={`rendered-icon ${className ?? ''}`}
      style={{ width: `calc(${dim} * 1.18)`, height: `calc(${dim} * 1.18)`, margin: `calc(${dim} * -0.09)`, ...style }}
    />
  );
}

export const GoldIcon = (p: RenderedIconProps) => <Rendered name="gold" {...p} />;
export const EchoIcon = (p: RenderedIconProps) => <Rendered name="echo" {...p} />;
export const ShardIcon = (p: RenderedIconProps) => <Rendered name="shard" {...p} />;
export const TrophyIcon = (p: RenderedIconProps) => <Rendered name="trophy" {...p} />;

export const RelicIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 2l4 6-4 14-4-14z" fill="currentColor" fillOpacity={0.35} />
    <path d="M8 8h8M12 2v20" strokeWidth={1.2} />
  </Svg>
);

export const TurretIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20h16M7 20l2-6h6l2 6" />
    <path d="M9 14l-1-4h8l-1 4" />
    <path d="M12 10V6m0 0l7-2M12 6L5 4" />
  </Svg>
);

export const EyeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
    <circle cx="12" cy="12" r="3.2" />
    <circle cx="12" cy="12" r="1.1" fill="currentColor" />
  </Svg>
);

/** Turret role glyphs: marksman crosshair, barrage burst, rapid triple bolts. */
export function TurretRoleGlyph({ role, ...p }: IconProps & { role: 'marksman' | 'barrage' | 'rapid' }) {
  if (role === 'barrage') {
    return (
      <Svg {...p}>
        <path d="M4 19c3-9 9-13 16-14" strokeDasharray="2 2.4" />
        <circle cx="17.5" cy="7" r="2.6" fill="currentColor" />
        <path d="M3 21l2.5-2.5M8 21l1-3M2 16l3 1" />
      </Svg>
    );
  }
  if (role === 'rapid') {
    return (
      <Svg {...p}>
        <path d="M3 7h12l-2-2M3 12h15l-2-2M3 17h12l-2-2" />
        <path d="M19 6l2 1-2 1M21 11l2 1-2 1" strokeWidth={1.4} />
      </Svg>
    );
  }
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <path d="M12 2v5M12 17v5M2 12h5M17 12h5" />
    </Svg>
  );
}

export const AdvanceIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3l3 5h-2v4h-2V8H9z" fill="currentColor" />
    <path d="M5 21l3-7h8l3 7" />
    <path d="M9 17h6" />
  </Svg>
);

export const PauseIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
    <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
  </Svg>
);

export const PlayIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 4l13 8-13 8z" fill="currentColor" />
  </Svg>
);

export const SoundIcon = ({ muted, ...p }: IconProps & { muted?: boolean }) => (
  <Svg {...p}>
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" fillOpacity={0.25} />
    {muted ? <path d="M16 9l5 6m0-6l-5 6" /> : <path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" />}
  </Svg>
);

export const SettingsIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9l2.1 2.1m10 10l2.1 2.1M4.9 19.1L7 17m10-10l2.1-2.1" />
  </Svg>
);

export const BookIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z" />
    <path d="M4 19V5M8 7h7M8 11h7" />
  </Svg>
);

export const CodexIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3l8 4v6c0 4-3.5 7-8 8-4.5-1-8-4-8-8V7z" />
    <path d="M9 11l3-3 3 3-3 3z" fill="currentColor" fillOpacity={0.35} />
  </Svg>
);


export const SkullIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 11a7 7 0 1114 0v3l-2 2v3H7v-3l-2-2z" />
    <circle cx="9" cy="11" r="1.6" fill="currentColor" />
    <circle cx="15" cy="11" r="1.6" fill="currentColor" />
    <path d="M10 19v-2m4 2v-2" />
  </Svg>
);

export const HomeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 11l9-7 9 7" />
    <path d="M5 10v10h5v-6h4v6h5V10" />
  </Svg>
);

export const RestartIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12a8 8 0 108-8H8" />
    <path d="M10 1L7 4l3 3" />
  </Svg>
);

export const ReplayIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M10 9l5 3-5 3z" fill="currentColor" />
  </Svg>
);

export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const LockIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 018 0v3" />
  </Svg>
);

export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12l5 5 9-10" />
  </Svg>
);


export const HourglassIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9" />
  </Svg>
);

export const HelmIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 15a8 8 0 0116 0v3H4z" fill="currentColor" fillOpacity={0.25} />
    <path d="M12 7v11M4 15h16" />
  </Svg>
);

export const FlameIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 3-6 0 2 1 3 2 3 0-3 0-5 1-8z" fill="currentColor" fillOpacity={0.3} />
  </Svg>
);

export const StarIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" fill="currentColor" fillOpacity={0.3} />
  </Svg>
);

/* Echo command icons ------------------------------------------------- */

function AbilityGlyphSvg({ ability, ...p }: IconProps & { ability: AbilityId }) {
  switch (ability) {
    case 'rally':
      return (
        <Svg {...p}>
          <path d="M3 14l11-6v12L3 15z" fill="currentColor" fillOpacity={0.3} />
          <path d="M14 8c3 0 6 2.5 6 6s-3 6-6 6" />
          <path d="M5 15l1 5h3l-1-4" />
        </Svg>
      );
    case 'aegis':
      return (
        <Svg {...p}>
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" fill="currentColor" fillOpacity={0.3} />
          <path d="M12 7v10M8 11h8" />
        </Svg>
      );
    case 'ancestral_echo':
      return (
        <Svg {...p}>
          <path d="M8 21v-6a4 4 0 118 0v6" fill="currentColor" fillOpacity={0.25} />
          <circle cx="12" cy="7" r="3" />
          <path d="M4 10c1 2 1 4 0 6M20 10c-1 2-1 4 0 6" strokeDasharray="2 2" />
        </Svg>
      );
    default:
      return (
        <Svg {...p}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 6v6l4 3" />
          <path d="M3 3l4 4M21 3l-4 4M3 21l4-4M21 21l-4-4" strokeWidth={1.4} />
        </Svg>
      );
  }
}

/* Unit class icons ---------------------------------------------------- */

export function ClassGlyph({ unitClass, ...p }: IconProps & { unitClass: UnitClass }) {
  switch (unitClass) {
    case 'light':
      return (
        <Svg {...p}>
          <path d="M5 19L17 7l2-3-3 2L4 18z" />
          <path d="M7 14l3 3M4 20l2-2" />
        </Svg>
      );
    case 'heavy':
      return (
        <Svg {...p}>
          <path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z" fill="currentColor" fillOpacity={0.3} />
        </Svg>
      );
    case 'ranged':
      return (
        <Svg {...p}>
          <path d="M6 3c8 3 8 15 0 18" />
          <path d="M6 3v18M4 12h16M17 9l3 3-3 3" />
        </Svg>
      );
    case 'cavalry':
      return (
        <Svg {...p}>
          <path d="M5 20l2-6-2-4 4-5 3 2 5-1 2 4-3 2v8" />
          <circle cx="10" cy="8" r="0.8" fill="currentColor" />
        </Svg>
      );
    case 'flying':
      return (
        <Svg {...p}>
          <path d="M2 13c4-1 6-5 10-6 4 1 6 5 10 6-3 0-5 2-6 4-1-2-3-3-4-3s-3 1-4 3c-1-2-3-4-6-4z" fill="currentColor" fillOpacity={0.25} />
        </Svg>
      );
    case 'siege':
      return (
        <Svg {...p}>
          <circle cx="8" cy="18" r="2.5" />
          <circle cx="17" cy="18" r="2.5" />
          <path d="M5 15h15M8 15l7-10M15 5l4 2" />
        </Svg>
      );
    case 'support':
      return (
        <Svg {...p}>
          <path d="M12 4v16M5 11h14" strokeWidth={2.6} />
        </Svg>
      );
    default:
      return (
        <Svg {...p}>
          <path d="M12 2l2 7h7l-5.5 4 2 7L12 16l-5.5 4 2-7L3 9h7z" fill="currentColor" fillOpacity={0.3} />
        </Svg>
      );
  }
}

/* Age emblems --------------------------------------------------------- */

function AgeEmblemSvg({ age, size = '1em', ...rest }: IconProps & { age: AgeId }) {
  const palette: Record<AgeId, [string, string]> = {
    hearth: ['#ffcf7a', '#8a4b16'],
    arcane: ['#c7b4ff', '#3b2777'],
    beast: ['#a6f0a0', '#1f5a2c'],
    runeforge: ['#ffb070', '#6a2a0c'],
    astral: ['#d6f6ff', '#2a4b7a'],
  };
  const [light, dark] = palette[age];
  const id = `age-${age}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" {...rest}>
      <defs>
        <radialGradient id={id} cx="0.5" cy="0.35" r="0.75">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      </defs>
      <path d="M24 2l18 8v14c0 11-8 18-18 22C14 42 6 35 6 24V10z" fill={`url(#${id})`} stroke="#f2cf86" strokeWidth="1.6" />
      <path d="M24 6l14 6v12c0 8.6-6 14.4-14 17.6C16 38.4 10 32.6 10 24V12z" fill="none" stroke="rgba(255,240,210,0.35)" strokeWidth="1" />
      <g fill="none" stroke="#fff6dc" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {age === 'hearth' && (
          <>
            <path d="M15 31l9-9 9 9" />
            <path d="M18 28v8h12v-8" />
            <path d="M24 13c2 3 4 4 4 7a4 4 0 01-8 0c0-2 2-3 4-7z" fill="#fff6dc" fillOpacity={0.8} />
          </>
        )}
        {age === 'arcane' && (
          <>
            <path d="M13 25c4-7 18-7 22 0-4 7-18 7-22 0z" />
            <circle cx="24" cy="25" r="3.5" fill="#fff6dc" />
            <path d="M24 12v4M24 34v4M15 15l2 3M33 15l-2 3" />
          </>
        )}
        {age === 'beast' && (
          <>
            <path d="M16 15c2 6 2 12 0 20M24 13c2 7 2 15 0 23M32 15c2 6 2 12 0 20" />
            <path d="M14 33c3 3 17 3 20 0" />
          </>
        )}
        {age === 'runeforge' && (
          <>
            <path d="M14 30h20l-2 5H16z" fill="#fff6dc" fillOpacity={0.5} />
            <path d="M17 30v-6h14v6M20 24l-3-8h14l-3 8" />
            <path d="M24 16v-4" />
          </>
        )}
        {age === 'astral' && (
          <>
            <path d="M24 11l3 9 9 1-7 6 2 9-7-5-7 5 2-9-7-6 9-1z" fill="#fff6dc" fillOpacity={0.6} />
            <circle cx="34" cy="14" r="1.5" fill="#fff6dc" />
            <circle cx="14" cy="34" r="1.2" fill="#fff6dc" />
          </>
        )}
      </g>
    </svg>
  );
}


/**
 * Painted UI art (Higgsfield-generated, public/assets/ui/art). Falls back to the vector glyph if the
 * image is missing, so the interface never shows a broken image.
 */
export function ArtIcon({ name, size = '1em', fallback, className, style, scale = 1.2 }: {
  name: string;
  size?: number | string;
  fallback?: ReactNode;
  className?: string;
  style?: CSSProperties;
  scale?: number;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <>{fallback ?? null}</>;
  }
  const dim = typeof size === 'number' ? `${size}px` : size;
  return (
    <img
      src={assetUrl(`assets/ui/art/${name}.webp`)}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`art-icon ${className ?? ''}`}
      style={{ width: `calc(${dim} * ${scale})`, height: `calc(${dim} * ${scale})`, margin: `calc(${dim} * ${(1 - scale) / 2})`, ...style }}
      onError={() => setFailed(true)}
    />
  );
}

/** Echo command icon. With `age`, each age's own painted icon (War Horn, Mana Surge...), falling back to the shared art, then the SVG. */
export function AbilityGlyph({ ability, age, size = '1em', className, ...rest }: IconProps & { ability: AbilityId; age?: AgeId }) {
  const svg = <AbilityGlyphSvg ability={ability} size={size} className={className} {...rest} />;
  const shared = <ArtIcon key={ability} name={ability} size={size} scale={1.25} fallback={svg} />;
  if (!age) {
    return shared;
  }
  // Keyed by name so a failed load for one age does not stick when the age changes.
  return <ArtIcon key={`${age}_${ability}`} name={`echo_${age}_${ability}`} size={size} scale={1.25} fallback={shared} />;
}

export function AgeEmblem({ age, size = '1em', className, ...rest }: IconProps & { age: AgeId }) {
  return <ArtIcon name={`crest_${age}`} size={size} scale={1.08} className={className} fallback={<AgeEmblemSvg age={age} size={size} className={className} {...rest} />} />;
}
