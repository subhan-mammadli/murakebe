import type { ReactNode } from 'react';

import { Chamfer, MurakebeOctagonMark, Octagon } from '@/components/nisbet';
import { cn } from '@/lib/utils';

interface NoticeProps {
  eyebrow?: string;
  title: string;
  message?: string;
  action?: ReactNode;
  className?: string;
}

/** Empty/error state: a double-hairline panel under the octagon mark. */
export function Notice({ eyebrow, title, message, action, className }: NoticeProps) {
  return (
    <div className={cn('mx-auto max-w-md py-16 sm:py-24', className)}>
      <Chamfer
        c={14}
        double
        line="var(--nb-hairline)"
        surface="var(--nb-bg-elevated)"
        innerClassName="px-6 py-10 text-center"
      >
        <Octagon
          size={64}
          fill="var(--nb-bg-recessed)"
          stroke="var(--nb-altin)"
          style={{ marginInline: 'auto' }}
        >
          <MurakebeOctagonMark size={34} />
        </Octagon>
        {eyebrow ? (
          <p className="nisbet-overline" style={{ margin: '20px 0 0' }}>
            {eyebrow}
          </p>
        ) : null}
        <h2
          style={{
            margin: '10px 0 0',
            fontSize: 26,
            fontWeight: 600,
            letterSpacing: '-0.015em',
            lineHeight: 1.3,
            color: 'var(--nb-text-primary)',
          }}
        >
          {title}
        </h2>
        {message ? (
          <p
            style={{
              margin: '14px auto 0',
              maxWidth: '36ch',
              fontSize: 14,
              lineHeight: 1.65,
              color: 'var(--nb-text-secondary)',
            }}
          >
            {message}
          </p>
        ) : null}
        {action ? <div style={{ marginTop: 24 }}>{action}</div> : null}
      </Chamfer>
    </div>
  );
}
