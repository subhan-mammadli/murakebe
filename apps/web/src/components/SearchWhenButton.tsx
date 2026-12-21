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
        className={cn(
          'flex h-10 items-center gap-1.5 rounded-none border px-3 text-[11.5px] font-medium transition-colors duration-200 disabled:opacity-50',
          active
            ? 'border-gold/45 bg-gold/10 text-gold-bright'
            : 'border-line bg-surface/55 text-muted hover:border-gold/30 hover:text-fg',
        )}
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
          className="-ml-1 grid h-6 w-6 place-items-center rounded-none text-faint transition-colors hover:bg-surface-2 hover:text-fg"
        >
          <X size={11} strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}

      {open ? (
        <div
          role="menu"
          aria-label={t('search.whenLabel')}
          className="absolute right-0 top-full z-40 mt-2 w-44 overflow-hidden rounded-xl border border-line-strong bg-bg/95 py-1 shadow-[var(--shadow)] backdrop-blur"
        >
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
              className={cn(
                'flex w-full items-center justify-between px-3 py-2 text-left text-[12px] transition-colors hover:bg-surface/70',
                option === value ? 'text-gold-bright' : 'text-muted hover:text-fg',
              )}
            >
              <span>{t(LABEL_KEYS[option])}</span>
              {option === value ? (
                <span aria-hidden="true" className="text-[10px]">
                  ✓
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
