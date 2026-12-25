import type { CSSProperties, ReactNode } from 'react';

/**
 * NISBET primitives, following `adapters/web.md` sections 4-5.
 *
 * Geometry contract: never combine `clip-path` with a visible `border` or
 * `box-shadow: inset` on the same element, because both follow the rectangular
 * box and break on the 45 degree corners. A frame is layered fills instead:
 * the wrapper is the outer 1px line, the surface sits inset by 1px with an
 * eroded chamfer.
 *
 * Erosion for chamfer C inset by d: C' = C + d*sqrt(2) - 2d
 *   d = 1px -> C - 0.59px; d = 4px -> C - 2.34px; d = 5px -> C - 2.93px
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

interface ChamferProps {
  children: ReactNode;
  /** Outer chamfer in px: 4 | 6 | 10 | 14. */
  c?: number;
  /** Line width in px; 1 for a hairline. */
  d?: number;
  /** Outer line colour. */
  line?: string;
  /** Interior fill. */
  surface?: string;
  /** Add the 4px inner ring (panels). */
  double?: boolean;
  className?: string;
  innerClassName?: string;
  style?: CSSProperties;
}

/**
 * Seamless chamfered frame (web adapter section 4).
 *
 * Layers, outermost first: the wrapper paints the outer line and carries its
 * own clip-path; the surface div is inset by `d` and clipped at the eroded
 * chamfer. With `double`, a second ring sits at 4px (the wrapper already
 * consumes `d`, so the offset inside is `4 - d`) and an inner surface caps it
 * at 5px.
 */
export function Chamfer({
  children,
  c = CHAMFER.md,
  d = 1,
  line = 'rgba(197,168,98,0.35)',
  surface = 'var(--nb-frame-surface, #15294A)',
  double = false,
  className,
  innerClassName,
  style,
}: ChamferProps) {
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
          <>
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: Math.max(0, 4 - d),
                background: 'rgba(197,168,98,0.14)',
                clipPath: chamferPolygon(insetChamfer(c, 4)),
                pointerEvents: 'none',
              }}
            />
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: Math.max(0, 5 - d),
                background: surface,
                clipPath: chamferPolygon(insetChamfer(c, 5)),
                pointerEvents: 'none',
              }}
            />
          </>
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
  stroke = 'var(--nb-hairline)',
  strokeWidth = 1,
  className,
  style,
  children,
}: OctagonProps) {
  const clip = small ? OCTAGON_SMALL : OCTAGON;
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
        clipPath: clip,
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
          clipPath: clip,
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** The murakebe mark inside an octagon: gold star, turquoise play. */
export function MurakebeOctagonMark({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 96 96" width={size} height={size} aria-hidden="true">
      <path
        d="M48,3 L55.65,29.52 L79.82,16.18 L66.48,40.35 L93,48 L66.48,55.65 L79.82,79.82 L55.65,66.48 L48,93 L40.35,66.48 L16.18,79.82 L29.52,55.65 L3,48 L29.52,40.35 L16.18,16.18 L40.35,29.52 Z"
        fill="var(--nb-altin)"
        strokeLinejoin="round"
      />
      <path d="M42 37 L58 48 L42 59 Z" fill="var(--nb-turkuaz)" />
    </svg>
  );
}

/**
 * Octagon gauge (web adapter section 5): an SVG octagon with a non-scaling
 * 1px track. `value` is a percentage (0-100).
 */
export function OctagonGauge({
  value,
  size = 112,
  stroke = '#14B8A6',
  label,
  caption = 'NISBET',
}: {
  value: number;
  size?: number;
  stroke?: string;
  label?: string;
  caption?: string;
}) {
  const pad = 1;
  const s = size - pad * 2;
  const k = s * 0.2929;
  const points = (
    [
      [pad + k, pad],
      [pad + s - k, pad],
      [pad + s, pad + k],
      [pad + s, pad + s - k],
      [pad + s - k, pad + s],
      [pad + k, pad + s],
      [pad, pad + s - k],
      [pad, pad + k],
    ] as const
  )
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  const perimeter = 4 * (s - 2 * k) + 4 * k * Math.SQRT2;
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="nisbet-gauge" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <polygon
          points={points}
          fill="none"
          stroke="rgba(139,155,180,0.20)"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
        <polygon
          points={points}
          fill="none"
          stroke={stroke}
          strokeWidth={2}
          strokeDasharray={`${((perimeter * clamped) / 100).toFixed(1)} ${perimeter.toFixed(1)}`}
          strokeDashoffset={0}
          strokeLinecap="butt"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="nisbet-gauge-label">
        {label ?? `${clamped.toFixed(1)}%`}
        <small>{caption}</small>
      </div>
    </div>
  );
}

/**
 * The murakebe line mark: a double octagon ring in gold, an eight-point star
 * outline in turquoise, and the play triangle at the centre. Lines, not
 * fills, so it stays legible from 16px to hero size.
 */
export function MurakebeLineMark({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 96 96" width={size} height={size} aria-hidden="true">
      <polygon
        points="35.9,4 60.1,4 92,35.9 92,60.1 60.1,92 35.9,92 4,60.1 4,35.9"
        fill="none"
        stroke="var(--nb-altin)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <polygon
        points="39.5,12 56.5,12 84,39.5 84,56.5 56.5,84 39.5,84 12,56.5 12,39.5"
        fill="none"
        stroke="var(--nb-altin)"
        strokeWidth="1"
        opacity="0.45"
        strokeLinejoin="round"
      />
      <g transform="translate(24 24) scale(0.5)">
        <path
          d="M48,3 L55.65,29.52 L79.82,16.18 L66.48,40.35 L93,48 L66.48,55.65 L79.82,79.82 L55.65,66.48 L48,93 L40.35,66.48 L16.18,79.82 L29.52,55.65 L3,48 L29.52,40.35 L16.18,16.18 L40.35,29.52 Z"
          fill="none"
          stroke="var(--nb-turkuaz)"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
      </g>
      <path d="M43 40 L57 48 L43 56 Z" fill="var(--nb-altin)" />
    </svg>
  );
}
