import type { SpiritualItem, SpiritualType } from '@murakebe/shared';
import { BookOpen, Heart, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { GirihPattern } from '@/components/GirihPattern';
import { StarDivider } from '@/components/Ornament';
import { SiteHeader } from '@/components/SiteHeader';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLanguage } from '@/i18n/useLanguage';
import { itemsOfType, refreshCatalog, useSpiritualCatalog } from '@/lib/spiritual';
import { cn } from '@/lib/utils';

const TYPES: Array<{ value: SpiritualType; icon: typeof BookOpen; key: string }> = [
  { value: 'dua', icon: Heart, key: 'dua' },
  { value: 'zikir', icon: Sparkles, key: 'zikir' },
  { value: 'hadis', icon: BookOpen, key: 'hadis' },
];

function ItemCard({ item }: { item: SpiritualItem }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const lang = language === 'tr' ? 'tr' : 'en';
  const [open, setOpen] = useState(false);

  return (
    <article className="plaque rounded-[16px] p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-[9px] text-gold/75">{item.title[lang]}</p>
          {item.arabic ? (
            <p
              dir="rtl"
              lang="ar"
              className="arabic-mark mt-3 text-[22px] leading-relaxed text-gold-bright"
            >
              {item.arabic}
            </p>
          ) : null}
          {item.transliteration ? (
            <p className="mt-2 text-[12px] italic leading-relaxed text-muted">
              {item.transliteration[lang]}
            </p>
          ) : null}
        </div>
        {item.repeat ? (
          <span className="shrink-0 rounded-none border border-gold/25 bg-gold/[0.06] px-2.5 py-1 text-[10.5px] tabular-nums text-gold-bright">
            ×{item.repeat}
          </span>
        ) : null}
      </div>

      <p
        className={cn(
          'mt-3 whitespace-pre-wrap text-[13px] leading-relaxed text-fg/90',
          !open && 'line-clamp-3',
        )}
      >
        {item.text[lang]}
      </p>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? t('spiritual.collapse') : t('spiritual.expand')}
        className="-ml-2 mt-2 grid h-8 w-8 place-items-center rounded-none text-[13px] font-medium text-gold/80 transition-colors hover:bg-gold/10 hover:text-gold-bright"
      >
        {open ? '−' : '+'}
      </button>

      <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-muted/85">
        {item.source.url ? (
          <a
            href={item.source.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-8 items-center underline underline-offset-2 transition-colors hover:text-gold-bright"
          >
            {item.source.label[lang]}
          </a>
        ) : (
          item.source.label[lang]
        )}
      </p>
    </article>
  );
}

export function SpiritualPage() {
  const { t } = useTranslation();
  const catalog = useSpiritualCatalog();
  const [type, setType] = useState<SpiritualType>('dua');
  const [refreshing, setRefreshing] = useState(false);

  useDocumentTitle(`${t('spiritual.title')} — murakebe`);

  const items = useMemo(() => itemsOfType(catalog, type), [catalog, type]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await refreshCatalog(true);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="relative flex min-h-svh flex-col">
      <GirihPattern />
      <SiteHeader back />

      <main className="relative mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">{t('spiritual.eyebrow')}</p>
            <h1 className="mt-2 font-serif text-[34px] leading-none tracking-[-0.02em] text-fg sm:text-[40px]">
              {t('spiritual.title')}
            </h1>
            <p className="mt-3 max-w-md text-[12px] leading-relaxed text-muted">
              {t('spiritual.intro')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-none border border-line px-3 py-1.5 text-[11.5px] font-medium text-muted transition-colors hover:border-gold/35 hover:text-gold-bright disabled:opacity-60"
          >
            <RefreshCw
              size={12}
              strokeWidth={2}
              className={refreshing ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
            {refreshing ? t('spiritual.refreshing') : t('spiritual.refresh')}
          </button>
        </div>

        <div
          role="tablist"
          aria-label={t('spiritual.typeLabel')}
          className="mt-7 inline-flex rounded-none border border-line bg-surface/55 p-0.5"
        >
          {TYPES.map((entry) => {
            const Icon = entry.icon;
            return (
              <button
                key={entry.value}
                type="button"
                role="tab"
                aria-selected={type === entry.value}
                onClick={() => setType(entry.value)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-none px-3.5 py-1.5 text-[11.5px] font-medium tracking-wide transition-colors duration-200',
                  type === entry.value
                    ? 'bg-gold text-[var(--nb-on-accent)]'
                    : 'text-muted hover:text-fg',
                )}
              >
                <Icon size={12} strokeWidth={2} aria-hidden="true" />
                {t(`spiritual.${entry.key}` as 'spiritual.dua')}
              </button>
            );
          })}
        </div>

        <StarDivider className="mt-6" starSize={5} />

        <div className="mt-4 flex items-center gap-2 text-[11px] text-faint">
          <span className="tabular-nums">{t('spiritual.count', { count: items.length })}</span>
          {catalog.updatedAt ? (
            <>
              <StarMark size={4} className="text-gold/50" />
              <span>{t('spiritual.updated', { date: catalog.updatedAt.slice(0, 10) })}</span>
            </>
          ) : null}
        </div>

        {items.length === 0 ? (
          <p className="mt-8 flex items-center gap-2 text-[12.5px] text-muted">
            {refreshing ? (
              <Loader2 size={13} className="animate-spin" aria-hidden="true" />
            ) : (
              <StarMark size={5} className="text-gold/55" />
            )}
            {t('spiritual.empty')}
          </p>
        ) : (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {items.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        )}

        <p className="mt-8 text-[11px] leading-relaxed text-muted/80">
          {t('spiritual.sourceNote')}
        </p>
      </main>
    </div>
  );
}
