import { useTheme } from '@/lib/theme';

const MOTIFS = {
  girih: (stroke: string) => (
    <g fill="none" stroke={stroke} strokeWidth="1">
      <rect x="62" y="62" width="36" height="36" />
      <rect x="62" y="62" width="36" height="36" transform="rotate(45 80 80)" />
      <path d="M0 80h44M116 80h44M80 0v44M80 116v44" />
      <path d="M18 18l18 18M142 18l-18 18M18 142l18-18M142 142l-18-18" />
    </g>
  ),
  iznik: (stroke: string) => (
    <g fill="none" stroke={stroke} strokeWidth="1">
      <path d="M80 8 L92 36 L120 48 L92 60 L80 88 L68 60 L40 48 L68 36 Z" />
      <circle cx="80" cy="48" r="10" />
      <path d="M0 48h40M120 48h40M80 88v40M80 0v8" />
      <path d="M8 8c10 8 10 20 0 28M152 8c-10 8-10 20 0 28" />
    </g>
  ),
  album: (stroke: string) => (
    <g fill="none" stroke={stroke} strokeWidth="1">
      <path d="M80 10c8 16 24 22 40 24-16 2-32 8-40 24-8-16-24-22-40-24 16-2 32-8 40-24Z" />
      <path d="M80 58v30M60 74h40" />
      <circle cx="80" cy="74" r="7" />
    </g>
  ),
  tezhip: (stroke: string) => (
    <g fill="none" stroke={stroke} strokeWidth="1">
      <path d="M80 6c6 18 22 26 42 28-20 2-36 10-42 28-6-18-22-26-42-28 20-2 36-10 42-28Z" />
      <path d="M80 62c4 10 12 15 24 16-12 1-20 6-24 16-4-10-12-15-24-16 12-1 20-6 24-16Z" />
      <path d="M112 22c-8 4-8 12 0 16M48 22c8 4 8 12 0 16" />
    </g>
  ),
} as const;

/**
 * Background lattice for the active theme package. Only the bundled motifs
 * are drawn; a package cannot inject its own SVG.
 */
export function GirihPattern({ className }: { className?: string }) {
  const { theme } = useTheme();
  const motif = theme.pattern === 'none' ? null : MOTIFS[theme.pattern];

  if (!motif) return null;

  return (
    <div
      aria-hidden="true"
      data-ornament={theme.ornament}
      className={
        className ??
        'pointer-events-none fixed inset-0 -z-10 text-gold opacity-[var(--motif-opacity,0.05)] [mask-image:radial-gradient(ellipse_at_50%_45%,black_35%,transparent_88%)]'
      }
    >
      <svg width="100%" height="100%" role="presentation">
        <defs>
          <pattern
            id={`motif-${theme.pattern}`}
            width="160"
            height="160"
            patternUnits="userSpaceOnUse"
          >
            {motif('currentColor')}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#motif-${theme.pattern})`} />
      </svg>
    </div>
  );
}
