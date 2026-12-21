import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { toggleThemeMode, useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

/** Quick header switch: flips between the light and dark side of the theme set. */
export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { mode } = useTheme();
  const label = mode === 'dark' ? t('theme.toLight') : t('theme.toDark');

  return (
    <button
      type="button"
      onClick={toggleThemeMode}
      aria-label={label}
      title={label}
      className={cn(
        'grid h-9 w-9 place-items-center rounded-none border border-transparent text-muted transition-colors duration-200 hover:border-line hover:bg-surface/70 hover:text-gold',
        className,
      )}
    >
      {mode === 'dark' ? (
        <Sun size={16} strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <Moon size={16} strokeWidth={1.5} aria-hidden="true" />
      )}
    </button>
  );
}
