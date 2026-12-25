import type { SearchWhen } from '@murakebe/shared';
import { Clock, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

export const WHEN_OPTIONS: SearchWhen[] = ['any', 'hour', 'today', 'week', 'month', 'year'];

const LABEL_KEYS = {
  any: 'search.whenAny',
  hour: 'search.whenHour',
  today: 'search.whenToday',
  week: 'search.whenWeek',
  month: 'search.whenMonth',
  year: 'search.whenYear',
} as const satisfies Record<SearchWhen, string>;

interface SearchWhenButtonProps {
  value: SearchWhen;
  onChange: (next: SearchWhen) => void;
  disabled?: boolean;
  className?: string;
}

/** Upload-date filter for the current search; the choice resets on submit. */
export function SearchWhenButton({
  value,
  onChange,
  disabled = false,
  className,
}: SearchWhenButtonProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const active = value !== 'any';

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn('relative flex shrink-0 items-center', className)}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        disabled={disabled}
        aria-label={t('search.whenLabel')}
        aria-haspopup="menu"
        aria-expanded={open}
        title={t('search.whenLabel')}
        aria-pressed={active}
        className={active ? 'nisbet-chip nisbet-chip--active' : 'nisbet-chip'}
      >
        <Clock size={13} strokeWidth={1.8} aria-hidden="true" />
        <span className="hidden sm:inline">{t(LABEL_KEYS[value])}</span>
      </button>
      {active ? (
        <button
          type="button"
          onClick={() => onChange('any')}
          aria-label={t('search.whenClear')}
          title={t('search.whenClear')}
          className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost"
          style={{ width: 32, height: 32, minWidth: 32, marginInlineStart: 4 }}
        >
          <X size={12} strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}

      {open ? (
        <div
          role="menu"
          aria-label={t('search.whenLabel')}
          className="nisbet-frame nisbet-frame-single absolute right-0 top-full z-40 mt-2 w-44"
        >
          <div className="nisbet-frame-inner" style={{ padding: 4 }}>
            {WHEN_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                role="menuitemradio"
                aria-checked={option === value}
                onClick={() => {
                  onChange(option);
                  setOpen(false);
                }}
                style={{
                  display: 'flex',
                  width: '100%',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  textAlign: 'start',
                  fontSize: 12,
                  color: option === value ? 'var(--nb-turkuaz)' : 'var(--nb-text-secondary)',
                  background: 'transparent',
                  border: 0,
                  cursor: 'pointer',
                }}
              >
                <span>{t(LABEL_KEYS[option])}</span>
                {option === value ? (
                  <span aria-hidden="true" style={{ fontSize: 10 }}>
                    ✓
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
