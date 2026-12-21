import type { CSSProperties, ReactNode } from 'react';

/**
 * NISBET chamfer frames.
 *
 * Geometry contract: never combine `clip-path` with a visible `border` or
 * `box-shadow: inset` on the same element, because both follow the rectangular
 * box and break on the 45 degree corners. A frame is layered fills instead:
 * the wrapper is the outer 1px line, the surface sits inset by 1px with an
 * eroded chamfer.
 *
 * Erosion for chamfer C inset by d: C' = C + d*sqrt(2) - 2d
 *   d = 1px -> C - 0.59px; d = 4px -> C - 2.34px
 */

export const CHAMFER = { xs: 4, sm: 6, md: 10, lg: 14 } as const;

export type ChamferSize = keyof typeof CHAMFER;

export function chamferPolygon(c: number): string {
  return `polygon(${c}px 0, calc(100% - ${c}px) 0, 100% ${c}px, 100% calc(100% - ${c}px), calc(100% - ${c}px) 100%, ${c}px 100%, 0 calc(100% - ${c}px), 0 ${c}px)`;
}

export function insetChamfer(c: number, d: number): number {
  return c + d * Math.SQRT2 - 2 * d;
}

/** The 45 degree octagon used for avatars, gauges and status badges. */
export const OCTAGON =
  'polygon(29.29% 0, 70.71% 0, 100% 29.29%, 100% 70.71%, 70.71% 100%, 29.29% 100%, 0 70.71%, 0 29.29%)';

export const OCTAGON_SMALL =
  'polygon(14.65% 0, 85.35% 0, 100% 14.65%, 100% 85.35%, 85.35% 100%, 14.65% 100%, 0 85.35%, 0 14.65%)';

interface ChamferFrameProps {
  c?: number;
  /** Inset of the surface from the outer line, in px. */
  d?: number;
  /** Draw the second hairline ring at 4px. */
  double?: boolean;
  /** Surface fill; defaults to the card token. */
  surface?: string;
  /** Outer line colour; defaults to the gold hairline. */
  line?: string;
  className?: string;
  innerClassName?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

export function ChamferFrame({
  c = CHAMFER.md,
  d = 1,
  double = false,
  surface = 'var(--nb-bg-surface)',
  line = 'var(--nb-hairline)',
  className,
  innerClassName,
  style,
  children,
}: ChamferFrameProps) {
  return (
    <div
      className={className}
      style={{
        position: 'relative',
        background: line,
        padding: d,
        clipPath: chamferPolygon(c),
        ...style,
      }}
    >
      <div
        className={innerClassName}
        style={{
          position: 'relative',
          zIndex: 1,
          height: '100%',
          background: surface,
          clipPath: chamferPolygon(insetChamfer(c, d)),
        }}
      >
        {double ? (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 3,
              background: line,
              clipPath: chamferPolygon(insetChamfer(c, d + 4)),
              opacity: 0.4,
              pointerEvents: 'none',
            }}
          />
        ) : null}
        <div style={{ position: 'relative', zIndex: 1, height: '100%' }}>{children}</div>
      </div>
    </div>
  );
}

interface OctagonProps {
  size?: number;
  small?: boolean;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

/** A clipped octagon box; the only non-chamfer shape NISBET allows. */
export function Octagon({
  size,
  small = false,
  fill = 'var(--nb-bg-recessed)',
  stroke = 'var(--nb-hairline-slate)',
  strokeWidth = 1,
  className,
  style,
  children,
}: OctagonProps) {
  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: size,
        height: size,
        display: 'grid',
        placeItems: 'center',
        background: stroke,
        padding: strokeWidth,
        clipPath: small ? OCTAGON_SMALL : OCTAGON,
        ...style,
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'grid',
          placeItems: 'center',
          background: fill,
          clipPath: small ? OCTAGON_SMALL : OCTAGON,
        }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * An SVG octagon gauge with a non-scaling 1px track, as specified in NISBET
 * section 4.3. The value arc uses the turquoise action colour by default.
 */
export function OctagonGauge({
  size = 112,
  value,
  label,
  caption,
  tone = 'var(--nb-turkuaz)',
}: {
  size?: number;
  /** 0..1 */
  value: number;
  label: string;
  caption?: string;
  tone?: string;
}) {
  const inset = size > 80 ? 1 : 0.75;
  const k = 0.2929 * (size - 2 * inset);
  const s = size - 2 * inset;
  const points = (
    [
      [k, inset],
      [s - k + inset, inset],
      [s + inset, k + inset],
      [s + inset, s - k + inset],
      [s - k + inset, s + inset],
      [k + inset, s + inset],
      [inset, s - k + inset],
      [inset, k + inset],
    ] as const
  )
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  // Perimeter of a regular octagon with side a: 8a, approximated from points.
  const perimeter = 8 * (s - 2 * k);
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <polygon
          points={points}
          fill="none"
          stroke="rgba(139,155,180,0.20)"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
        <polygon
          points={points}
          fill="none"
          stroke={tone}
          strokeWidth={2}
          strokeDasharray={`${(perimeter * clamped).toFixed(1)} ${perimeter.toFixed(1)}`}
          strokeDashoffset={0}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          placeItems: 'center',
          textAlign: 'center',
        }}
      >
        <div>
          <div
            className="nisbet-nums"
            style={{
              fontSize: size > 80 ? 26 : 16,
              fontWeight: 600,
              color: 'var(--nb-text-primary)',
            }}
          >
            {label}
          </div>
          {caption ? (
            <div className="nisbet-overline" style={{ color: 'var(--nb-text-secondary)' }}>
              {caption}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
