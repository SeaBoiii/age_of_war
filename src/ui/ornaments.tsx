import type { CSSProperties, ReactNode } from 'react';
import { assetUrl } from './assetUrl';

/** Drawn ornaments shared by every panel: filigree corners, dividers, ribbons and gauges. */

export function CornerSvg({ style }: { style: CSSProperties }) {
  return (
    <svg viewBox="0 0 40 40" className="pointer-events-none absolute" style={style} aria-hidden="true">
      <path d="M2 38V14C2 7 7 2 14 2h24" fill="none" stroke="var(--bronze-hi)" strokeWidth="1.6" />
      <path d="M6 38V16c0-5.5 4.5-10 10-10h22" fill="none" stroke="var(--bronze)" strokeWidth="0.9" opacity="0.7" />
      <path d="M2 14c5 0 8 3 8 8M14 2c0 5 3 8 8 8" fill="none" stroke="var(--bronze-hi)" strokeWidth="1.1" />
      <circle cx="10" cy="10" r="2.4" fill="var(--bronze-hi)" />
      <path d="M10 6.2l1.2 2.6 2.6 1.2-2.6 1.2-1.2 2.6-1.2-2.6-2.6-1.2 2.6-1.2z" fill="#fff3d2" opacity="0.85" />
    </svg>
  );
}

/** A painted gilded corner (generated art); the vector corner stays as the fallback underneath. */
function CornerArt({ style }: { style: CSSProperties }) {
  return (
    <span className="corner-art pointer-events-none absolute" style={{ ...style, backgroundImage: `url(${assetUrl('assets/ui/art/ornament_corner.webp')})` }} aria-hidden="true" />
  );
}

/** Four filigree corners positioned on the parent (which must be position: relative). */
export function Corners({ size = 'calc(var(--u, 1cqh) * 3.4)', inset = '-1px' }: { size?: string; inset?: string }) {
  // The painted filigree is drawn a little larger than the old vector corner and hangs just outside the frame.
  const big: CSSProperties = { width: `calc(${size} * 1.9)`, height: `calc(${size} * 1.9)` };
  const outset = `calc(${inset} - ${size} * 0.22)`;
  return (
    <>
      <CornerArt style={{ ...big, top: outset, left: outset }} />
      <CornerArt style={{ ...big, top: outset, right: outset, transform: 'scaleX(-1)' }} />
      <CornerArt style={{ ...big, bottom: outset, left: outset, transform: 'scaleY(-1)' }} />
      <CornerArt style={{ ...big, bottom: outset, right: outset, transform: 'scale(-1,-1)' }} />
    </>
  );
}

export function OrnateDivider({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`} aria-hidden="true">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[var(--bronze)] to-[var(--bronze-hi)]" />
      <svg viewBox="0 0 24 12" width="2.2em" height="1.1em">
        <path d="M0 6h7M17 6h7" stroke="var(--bronze-hi)" strokeWidth="1.2" />
        <path d="M12 1l5 5-5 5-5-5z" fill="none" stroke="var(--bronze-hi)" strokeWidth="1.2" />
        <path d="M12 3.6l2.4 2.4-2.4 2.4-2.4-2.4z" fill="var(--gold)" />
      </svg>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[var(--bronze)] to-[var(--bronze-hi)]" />
    </div>
  );
}

/** Notched heraldic ribbon used for titles and labels. */
export function Ribbon({ children, tone = 'bronze', className = '', style }: { children: ReactNode; tone?: 'bronze' | 'crimson' | 'azure' | 'echo'; className?: string; style?: CSSProperties }) {
  return (
    <div className={`ribbon ribbon-${tone} ${className}`} style={style}>
      <span>{children}</span>
    </div>
  );
}

/** Circular progress ring (0..1). Optional second arc for split gauges. */
export function RingGauge({
  value,
  color,
  track = 'rgba(255,255,255,0.12)',
  width = 3.2,
  size = '100%',
  className = '',
  startAngle = -90,
  glow = false,
}: {
  value: number;
  color: string;
  track?: string;
  width?: number;
  size?: string;
  className?: string;
  startAngle?: number;
  glow?: boolean;
}) {
  const r = 20 - width / 2;
  const circumference = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className={`pointer-events-none ${className}`} aria-hidden="true" style={{ transform: `rotate(${startAngle + 90}deg)` }}>
      <circle cx="20" cy="20" r={r} fill="none" stroke={track} strokeWidth={width} />
      <circle
        cx="20"
        cy="20"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={`${circumference * clamped} ${circumference}`}
        transform="rotate(-90 20 20)"
        style={{ transition: 'stroke-dasharray 180ms linear', filter: glow ? `drop-shadow(0 0 2px ${color})` : undefined }}
      />
    </svg>
  );
}

/**
 * Health bar with a damage trail: the bright fill drops instantly, a pale trail follows
 * after a short delay so every hit reads clearly. Segment ticks give scale at a glance.
 */
export function TrailBar({
  ratio,
  color,
  danger = false,
  height = 'calc(var(--u) * 1.7)',
  segments = 10,
  align = 'left',
  label,
}: {
  ratio: number;
  color: string;
  danger?: boolean;
  height?: string;
  segments?: number;
  align?: 'left' | 'right';
  label?: string;
}) {
  const pct = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
  const side: CSSProperties = align === 'right' ? { right: 0 } : { left: 0 };
  return (
    <div className="trail-bar" style={{ height }} role="meter" aria-label={label} aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="trail" style={{ ...side, width: pct }} />
      <div className={`fill ${danger ? 'danger' : ''}`} style={{ ...side, width: pct, ['--bar' as string]: color }} />
      <div className="ticks" style={{ backgroundSize: `calc(100% / ${segments}) 100%` }} />
    </div>
  );
}
