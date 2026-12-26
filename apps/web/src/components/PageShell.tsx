import type { ReactNode } from 'react';

import { GirihPattern } from '@/components/GirihPattern';
import { Chamfer } from '@/components/nisbet';
import { StarDivider } from '@/components/Ornament';
import { SiteHeader } from '@/components/SiteHeader';

export const DISPLAY_FONT = "'Plus Jakarta Sans Variable', var(--nb-font-sans)";

/**
 * Shared NISBET page structure for the calm local pages (Tasks, Notes, Words,
 * Spiritual, Settings): girih lattice behind, sticky header, one centred
 * column, overline + display title + short intro, star divider, then panels.
 */
export function PageShell({
  eyebrow,
  title,
  intro,
  aside,
  search,
  children,
  width = 820,
}: {
  eyebrow: string;
  title: string;
  intro?: string;
  aside?: ReactNode;
  /** Optional search field shown in the header (like Results). */
  search?: ReactNode;
  children: ReactNode;
  width?: number;
}) {
  return (
    <div className="relative flex min-h-svh flex-col overflow-x-clip">
      <GirihPattern />
      <SiteHeader back>{search}</SiteHeader>

      <main
        style={{
          position: 'relative',
          width: `min(${width}px, 100% - 32px)`,
          marginInline: 'auto',
          flex: 1,
          paddingTop: 'clamp(24px, 4vw, 40px)',
          paddingBottom: 48,
        }}
      >
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div style={{ minWidth: 0, maxWidth: '42rem' }}>
            <p className="nisbet-overline" style={{ margin: 0 }}>
              {eyebrow}
            </p>
            <h1
              style={{
                margin: '8px 0 0',
                fontFamily: DISPLAY_FONT,
                fontSize: 'clamp(32px, 5vw, 42px)',
                fontWeight: 700,
                letterSpacing: '-0.025em',
                lineHeight: 1.05,
                color: 'var(--nb-text-primary)',
              }}
            >
              {title}
            </h1>
            {intro ? (
              <p
                style={{
                  margin: '12px 0 0',
                  fontSize: 13,
                  lineHeight: 1.65,
                  color: 'var(--nb-text-secondary)',
                }}
              >
                {intro}
              </p>
            ) : null}
          </div>
          {aside ? <div style={{ flexShrink: 0 }}>{aside}</div> : null}
        </header>

        <StarDivider style={{ marginTop: 24 }} starSize={5} />

        <div
          style={{
            marginTop: 24,
            display: 'grid',
            // Keep the column inside the page on narrow screens: an implicit
            // `auto` track grows to the widest child's min-content (settings
            // chips/fieldsets) instead of wrapping inside the viewport.
            gridTemplateColumns: 'minmax(0, 1fr)',
            gap: 16,
          }}
        >
          {children}
        </div>
      </main>
    </div>
  );
}

/** Framed panel: gold hairline + inner ring via layered clip-path fills. */
export function Panel({
  children,
  style,
  innerClassName = 'p-5 sm:p-6',
  line = 'var(--nb-hairline)',
  surface = 'var(--nb-bg-elevated)',
}: {
  children: ReactNode;
  style?: React.CSSProperties;
  innerClassName?: string;
  line?: string;
  surface?: string;
}) {
  return (
    <Chamfer
      c={14}
      double
      line={line}
      surface={surface}
      innerClassName={innerClassName}
      {...(style ? { style } : {})}
    >
      {children}
    </Chamfer>
  );
}

/** Panel heading: icon + title, optional trailing meta (counter, badge…). */
export function SectionTitle({
  id,
  icon,
  children,
  meta,
}: {
  id?: string;
  icon?: ReactNode;
  children: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      {icon ? (
        <span
          className="gold-text"
          style={{ display: 'inline-flex', flexShrink: 0 }}
          aria-hidden="true"
        >
          {icon}
        </span>
      ) : null}
      <h2
        id={id}
        style={{
          margin: 0,
          fontFamily: DISPLAY_FONT,
          fontSize: 18,
          fontWeight: 600,
          letterSpacing: '-0.01em',
          lineHeight: 1.25,
          color: 'var(--nb-text-primary)',
        }}
      >
        {children}
      </h2>
      {meta != null ? (
        <div style={{ marginInlineStart: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          {meta}
        </div>
      ) : null}
    </div>
  );
}

/** Quiet status/undo bar with aria-live; used by local lists. */
export function StatusBar({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: 'info' | 'error';
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className={tone === 'error' ? 'warm-text' : undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        padding: '8px 14px',
        fontSize: 12,
        lineHeight: 1.5,
        color: tone === 'error' ? undefined : 'var(--nb-text-secondary)',
        background: 'var(--nb-bg-recessed)',
        clipPath:
          'polygon(6px 0, calc(100% - 6px) 0, 100% 6px, 100% calc(100% - 6px), calc(100% - 6px) 100%, 6px 100%, 0 calc(100% - 6px), 0 6px)',
      }}
    >
      {children}
    </div>
  );
}

/** Centred local-first footer note; optional settings link is passed in. */
export function PageFooterNote({ children }: { children: ReactNode }) {
  return (
    <p
      style={{
        margin: '28px auto 0',
        maxWidth: '44rem',
        textAlign: 'center',
        fontSize: 11,
        lineHeight: 1.65,
        color: 'var(--nb-text-secondary)',
      }}
    >
      {children}
    </p>
  );
}
