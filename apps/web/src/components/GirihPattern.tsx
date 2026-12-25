/**
 * Background girih lattice in the NISBET language: one minimal strapwork,
 * 3-5 percent opacity, behind content and never over text. The pattern and
 * its colour come from `styles/nisbet.css` (`.nisbet-bg-girih` on the page
 * body class, or this fixed layer where a page opts in).
 */
export function GirihPattern({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={className ?? 'nisbet-bg-girih pointer-events-none fixed inset-0 -z-10'}
    />
  );
}
