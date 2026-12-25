import type { CSSProperties } from 'react';

import { StarMark } from '@/components/StarMark';

/**
 * Hairline with an eight-pointed star in the middle. Drawn with NISBET
 * tokens and an inline style so it works on every page without legacy CSS.
 */
export function StarDivider({
  className,
  starSize = 6,
  style,
}: {
  className?: string;
  starSize?: number;
  style?: CSSProperties;
}) {
  return (
    <div
      className={className}
      aria-hidden="true"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        width: '100%',
        ...style,
      }}
    >
      <span style={{ flex: 1, height: 1, background: 'var(--nb-divider)' }} />
      <StarMark size={starSize} className="gold-text" />
      <span style={{ flex: 1, height: 1, background: 'var(--nb-divider)' }} />
    </div>
  );
}
