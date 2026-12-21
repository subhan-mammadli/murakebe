import type { SearchResult } from '@murakebe/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { StarMark } from '@/components/StarMark';
import { cn } from '@/lib/utils';

function Meta({ result }: { result: SearchResult }) {
  const parts = [result.viewsText, result.publishedText].filter(Boolean);
  if (parts.length === 0) return null;
  return <>{parts.join(' · ')}</>;
}

export function VideoRow({ result }: { result: SearchResult }) {
  const { t } = useTranslation();
  const [thumbFailed, setThumbFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  return (
    <Link
      to={`/watch/${result.id}`}
      className="group relative -mx-2 grid grid-cols-[minmax(128px,40%)_1fr] gap-3 rounded-xl px-2 py-4 transition-colors duration-200 hover:bg-surface/45 focus-visible:bg-surface/45 sm:-mx-3 sm:grid-cols-[300px_1fr] sm:gap-6 sm:px-3 sm:py-5"
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-[9px] border border-line bg-surface-2 transition-colors duration-300 group-hover:border-gold/35">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-[8px] border border-white/[0.04]"
        />
        {!thumbFailed && result.thumbnail ? (
          <img
            src={result.thumbnail}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setThumbFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="grid h-full w-full place-items-center bg-gradient-to-br from-lapis/35 via-surface-2 to-bg-deep">
            <StarMark size={20} className="text-gold/35" />
          </div>
        )}

        {result.live ? (
          <span className="absolute bottom-1.5 right-1.5 rounded-[3px] bg-danger px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-white">
            {t('search.live')}
          </span>
        ) : result.durationText ? (
          <span className="absolute bottom-1.5 right-1.5 rounded-[3px] bg-black/80 px-1.5 py-0.5 text-[10px] font-medium tabular-nums leading-none text-[var(--nb-text-primary)]">
            {result.durationText}
          </span>
        ) : null}
      </div>

      <div className="min-w-0 pt-0.5">
        <h3 className="line-clamp-2 text-[14.5px] font-medium leading-[1.35] text-fg transition-colors group-hover:text-gold-bright sm:text-[16.5px] sm:leading-[1.4]">
          {result.title}
        </h3>

        <div className="mt-2 flex items-center gap-2 text-[12px] text-muted sm:mt-2.5 sm:text-[12.5px]">
          {result.channel.avatar && !avatarFailed ? (
            <img
              src={result.channel.avatar}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setAvatarFailed(true)}
              className="h-5 w-5 shrink-0 rounded-none object-cover ring-1 ring-gold/35 sm:h-6 sm:w-6"
            />
          ) : (
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-none border border-gold/25 text-gold/60 sm:h-6 sm:w-6">
              <StarMark size={4} />
            </span>
          )}
          <span className="truncate">{result.channel.name}</span>
        </div>

        <p className="mt-1 text-[12px] text-faint sm:text-[12.5px]">
          <Meta result={result} />
        </p>
      </div>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-1 top-1/2 hidden -translate-y-1/2 text-gold/0 transition-colors duration-300 group-hover:text-gold/40 sm:block"
      >
        <StarMark size={5} />
      </span>
    </Link>
  );
}

export function VideoRowSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-[minmax(128px,40%)_1fr] gap-3 py-4 sm:grid-cols-[300px_1fr] sm:gap-6 sm:py-5',
        className,
      )}
    >
      <div className="skeleton aspect-video w-full rounded-[9px]" />
      <div className="pt-1">
        <div className="skeleton h-4 w-[92%] rounded-sm" />
        <div className="skeleton mt-2 h-4 w-[64%] rounded-sm" />
        <div className="skeleton mt-4 h-3 w-32 rounded-sm" />
        <div className="skeleton mt-2 h-3 w-40 rounded-sm" />
      </div>
    </div>
  );
}
