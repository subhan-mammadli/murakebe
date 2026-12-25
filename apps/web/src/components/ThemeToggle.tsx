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
      className={cn('nisbet-btn nisbet-btn--icon nisbet-btn--ghost', className)}
    >
      {mode === 'dark' ? (
        <Sun size={16} strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <Moon size={16} strokeWidth={1.5} aria-hidden="true" />
      )}
    </button>
  );
}
