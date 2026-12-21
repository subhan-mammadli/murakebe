import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Medallion, StarDivider } from '@/components/Ornament';
import { refreshKids, useKids } from '@/lib/kids';
import { isNative } from '@/lib/native';
import { cn } from '@/lib/utils';

/**
 * Settings cover: the app identity, active family (Kids only) and the theme
 * in one glance, then the sections below.
 */
export function SettingsHero() {
  const { t } = useTranslation();
  const kids = useKids();
  const native = isNative();

  return (
    <header className="relative">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <Medallion className="shrink-0">
          <span className="grid h-16 w-16 place-items-center rounded-none bg-surface/60 text-gold sm:h-20 sm:w-20">
            <span className="font-serif text-[26px] leading-none sm:text-[32px]">م</span>
          </span>
        </Medallion>

        <div className="min-w-0">
          <p className="eyebrow">{t('settings.eyebrow')}</p>
          <h1 className="mt-2 font-serif text-[34px] leading-none tracking-[-0.02em] text-fg sm:text-[42px]">
            {t('settings.title')}
          </h1>
          <p className="mt-3 max-w-md text-[13px] leading-relaxed text-muted">
            {t('settings.intro')}
          </p>
        </div>
      </div>

      {kids.active ? (
        <div className="plaque mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-faint">
            {t('kids.familySection')}
          </span>
          <span className="text-[12.5px] font-medium text-fg">
            {kids.familyName ?? t('kids.title')}
          </span>
          <span className="text-[11.5px] text-muted">
            {t('kids.rulesCount', { count: kids.ruleCount })} ·{' '}
            {t('kids.channelsCount', { count: kids.channelCount })}
          </span>
          <button
            type="button"
            onClick={() => void refreshKids()}
            disabled={kids.syncing}
            className="ml-auto inline-flex items-center gap-1.5 rounded-none border border-gold/35 px-3 py-1 text-[10.5px] font-medium text-gold-bright transition-colors hover:bg-gold/10 hover:text-fg disabled:opacity-60"
          >
            {kids.syncing ? (
              <Loader2 size={10} className="animate-spin" aria-hidden="true" />
            ) : null}
            {kids.syncing ? t('kids.syncing') : t('kids.sync')}
          </button>
        </div>
      ) : null}

      <StarDivider className={cn('mt-7 w-full', native ? '' : 'mb-1')} starSize={5} />
    </header>
  );
}
