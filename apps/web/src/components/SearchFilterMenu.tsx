import type { LucideIcon } from 'lucide-react';
import { X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { cn } from '@/lib/utils';

export interface SearchFilterOption<T extends string> {
  value: T;
  label: string;
}

interface SearchFilterMenuProps<T extends string> {
  icon: LucideIcon;
  /** Accessible name of the trigger and the menu. */
  label: string;
  /** Visible label while the default option is active. */
  summary: string;
  options: ReadonlyArray<SearchFilterOption<T>>;
  value: T;
  defaultValue: T;
  onChange: (next: T) => void;
  clearLabel: string;
  disabled?: boolean | undefined;
  disabledHint?: string | undefined;
  className?: string | undefined;
}

/**
 * One filter control: a 44px-safe chip trigger, a keyboard-driven radio menu
 * (arrows, Home/End, Escape returns focus to the trigger) and a quick clear
 * button while a non-default option is active.
 */
export function SearchFilterMenu<T extends string>({
  icon: Icon,
  label,
  summary,
  options,
  value,
  defaultValue,
  onChange,
  clearLabel,
  disabled = false,
  disabledHint,
  className,
}: SearchFilterMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();
  const active = value !== defaultValue;
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, close]);

  // Move focus to the selected option when the menu opens.
  useEffect(() => {
    if (!open) return;
    setFocusIndex(selectedIndex);
    const id = requestAnimationFrame(() => {
      itemRefs.current[selectedIndex]?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [open, selectedIndex]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[focusIndex]?.focus();
  }, [open, focusIndex]);

  const moveTo = (index: number) => {
    const next = (index + options.length) % options.length;
    setFocusIndex(next);
  };

  const onItemKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        moveTo(index + 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        moveTo(index - 1);
        break;
      case 'Home':
        event.preventDefault();
        moveTo(0);
        break;
      case 'End':
        event.preventDefault();
        moveTo(options.length - 1);
        break;
      case 'Tab':
        setOpen(false);
        break;
      default:
        break;
    }
  };

  const triggerId = `${menuId}-trigger`;

  return (
    <div
      ref={rootRef}
      className={cn('search-filter relative flex shrink-0 items-center', className)}
    >
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) setOpen(true);
          }
        }}
        disabled={disabled}
        aria-label={disabled && disabledHint ? `${label}. ${disabledHint}` : label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={disabled && disabledHint ? disabledHint : label}
        data-active={active ? 'true' : undefined}
        className={active ? 'nisbet-chip nisbet-chip--active' : 'nisbet-chip'}
      >
        <Icon size={13} strokeWidth={1.8} aria-hidden="true" />
        <span>{summary}</span>
      </button>
      {active && !disabled ? (
        <button
          type="button"
          onClick={() => onChange(defaultValue)}
          aria-label={clearLabel}
          title={clearLabel}
          className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost search-filter-clear"
        >
          <X size={12} strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}

      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          className="search-menu nisbet-frame nisbet-frame-single"
        >
          <div className="nisbet-frame-inner" style={{ padding: 4 }}>
            {options.map((option, index) => {
              const selected = option.value === value;
              const roving = index === (focusIndex >= 0 ? focusIndex : selectedIndex);
              return (
                <button
                  key={option.value}
                  ref={(node) => {
                    itemRefs.current[index] = node;
                  }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  tabIndex={roving ? 0 : -1}
                  onClick={() => {
                    onChange(option.value);
                    close(true);
                  }}
                  onKeyDown={(event) => onItemKeyDown(event, index)}
                  onFocus={() => setFocusIndex(index)}
                  data-selected={selected ? 'true' : undefined}
                  className="search-menu-item"
                >
                  <span>{option.label}</span>
                  {selected ? (
                    <span aria-hidden="true" className="search-menu-check">
                      ✓
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
