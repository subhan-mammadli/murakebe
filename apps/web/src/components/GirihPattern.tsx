/**
 * Background girih lattice, following the NISBET rule: a repeating minimal
 * strapwork around 3-5 percent opacity, behind content, never over text.
 *
 * It is a single static SVG, drawn from the theme's hairline colour, so an
 * imported theme cannot inject its own markup.
 */
export function GirihPattern({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={
        className ?? 'pointer-events-none fixed inset-0 -z-10 opacity-[0.04]'
      }
    >
      <svg width="100%" height="100%" role="presentation">
        <defs>
          <pattern id="nisbet-girih" width="120" height="120" patternUnits="userSpaceOnUse">
            <g fill="none" stroke="var(--nb-altin)" strokeWidth="1">
              <rect x="35" y="35" width="50" height="50" />
              <rect x="35" y="35" width="50" height="50" transform="rotate(45 60 60)" />
              <circle cx="60" cy="60" r="12" />
              <circle cx="0" cy="0" r="24" />
              <circle cx="120" cy="0" r="24" />
              <circle cx="0" cy="120" r="24" />
              <circle cx="120" cy="120" r="24" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#nisbet-girih)" />
      </svg>
    </div>
  );
}
