import { Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { cn, isEditableTarget } from '@/lib/utils';

interface SearchBarProps {
  value?: string;
  onSubmit: (query: string) => void;
  /** Called when the clear control empties a non-empty field. */
  onClear?: () => void;
  /** Called when Enter is pressed on an empty field. */
  onEmptySubmit?: () => void;
  autoFocus?: boolean;
  compact?: boolean;
  /** Large courtyard variant: 48px mobile / 56px desktop, chamfer-md. */
  hero?: boolean;
  showShortcut?: boolean;
  className?: string;
  placeholder?: string;
}

function isApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform);
}

export function SearchBar({
  value: controlledValue,
  onSubmit,
  onClear,
  onEmptySubmit,
  autoFocus = false,
  compact = false,
  hero = false,
  showShortcut = true,
  className,
  placeholder,
}: SearchBarProps) {
  const { t } = useTranslation();
  const [value, setValue] = useState(controlledValue ?? '');
  const label = placeholder ?? t('common.search');
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  useEffect(() => {
    if (controlledValue !== undefined) setValue(controlledValue);
  }, [controlledValue]);

  useEffect(() => {
    if (!autoFocus) return;
    const media = window.matchMedia('(pointer: fine)');
    if (media.matches) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    if (!showShortcut) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const finePointer = window.matchMedia('(pointer: fine)').matches;
      if (!finePointer || isEditableTarget(event.target)) return;

      const isK = event.key.toLowerCase() === 'k';
      if ((event.metaKey || event.ctrlKey) && isK) {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        return;
      }

      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showShortcut]);

  const submit = () => {
    const query = value.trim();
    if (!query) {
      if (onEmptySubmit) onEmptySubmit();
      else inputRef.current?.focus();
      return;
    }
    onSubmit(query);
  };

  const clear = () => {
    setValue('');
    if (onClear) onClear();
    else inputRef.current?.focus();
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className={cn(
        'nisbet-search w-full',
        compact && 'search-compact',
        hero && 'nisbet-search--hero',
        className,
      )}
    >
      <Search
        size={compact ? 15 : hero ? 19 : 17}
        strokeWidth={1.6}
        aria-hidden="true"
        style={{ flexShrink: 0, color: 'var(--nb-text-secondary)' }}
      />
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder={label}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) {
            event.preventDefault();
            setValue('');
          }
        }}
        style={{
          minWidth: 0,
          flex: 1,
          appearance: 'none',
          background: 'transparent',
          border: 0,
          outline: 'none',
          color: 'var(--nb-text-primary)',
          fontSize: compact ? 13.5 : hero ? 16 : 15,
        }}
      />

      {value ? (
        <button
          type="button"
          onClick={clear}
          aria-label={t('common.clearSearch')}
          className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost search-clear"
        >
          <X size={compact ? 13 : 15} strokeWidth={1.8} aria-hidden="true" />
        </button>
      ) : showShortcut ? (
        <kbd className="hidden sm:inline-flex">{isApplePlatform() ? '⌘K' : 'Ctrl K'}</kbd>
      ) : null}
    </form>
  );
}
