import type { ExternalInfo } from '@murakebe/shared';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { DownloadButton } from '@/components/DownloadButton';
import { GirihPattern } from '@/components/GirihPattern';
import { Notice } from '@/components/Notice';
import { SearchBar } from '@/components/SearchBar';
import { ShareButton } from '@/components/ShareButton';
import { SiteHeader } from '@/components/SiteHeader';
import { StarLoader } from '@/components/StarLoader';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { ApiError, api, shouldRetry } from '@/lib/api';
import { translateError } from '@/lib/errors';
import { externalEmbedUrl, searchTarget } from '@/lib/links';
import { apiUrl, isNative } from '@/lib/native';
import { cn, formatClock } from '@/lib/utils';

export function ExternalPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const native = isNative();

  const url = (params.get('url') ?? '').trim();

  const infoQuery = useQuery({
    queryKey: ['external', url],
    queryFn: () => api.external(url),
    enabled: url.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: shouldRetry,
  });

  // If on-device extraction fails (private post, login wall), Android falls
  // back to the platform's single-post embed. That still needs short links
  // expanded first.
  const resolvedQuery = useQuery({
    queryKey: ['resolve', url],
    queryFn: () => api.resolveLink(url),
    enabled: url.length > 0 && native && infoQuery.isError && !infoQuery.data,
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });

  const info = infoQuery.data;
  const targetUrl = resolvedQuery.data?.url ?? url;
  const embedUrl = native && !info ? externalEmbedUrl(targetUrl) : null;
  const platform = info
    ? info.platform === 'instagram'
      ? t('external.instagram')
      : t('external.tiktok')
    : targetUrl.includes('instagram')
      ? t('external.instagram')
      : t('external.tiktok');

  useDocumentTitle(info ? `${info.title} — murakebe` : `${platform} — murakebe`);

  const runSearch = (query: string) => {
    navigate(searchTarget(query));
  };

  const unreadable = infoQuery.error instanceof ApiError && infoQuery.error.status < 500;

  const header = (
    <SiteHeader back>
      <SearchBar
        onSubmit={runSearch}
        compact
        className="max-w-[520px]"
        placeholder={t('common.search')}
      />
    </SiteHeader>
  );

  if (!url) {
    return (
      <div className="relative flex min-h-svh flex-col">
        <GirihPattern />
        {header}
        <main className="relative flex-1">
          <Notice
            eyebrow={t('external.eyebrow')}
            title={t('external.unavailableTitle')}
            message={t('external.unavailableMessage')}
            action={
              <button type="button" className="btn-gold" onClick={() => navigate('/')}>
                {t('common.backToNiche')}
              </button>
            }
          />
        </main>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-svh flex-col">
      <GirihPattern />
      {header}

      <main className="relative mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
        {native ? (
          infoQuery.isPending ? (
            <StarLoader label={t('external.loading')} className="py-24" />
          ) : info ? (
            <CleanPost info={info} url={url} />
          ) : resolvedQuery.isPending ? (
            <StarLoader label={t('external.loading')} className="py-24" />
          ) : embedUrl ? (
            <article>
              <div className="flex items-center gap-2">
                <StarMark size={5} className="text-gold/70" />
                <p className="eyebrow">{platform}</p>
              </div>
              <h1 className="mt-3 font-serif text-[26px] leading-tight text-fg sm:text-[30px]">
                {platform}
              </h1>
              <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-black">
                <iframe
                  src={embedUrl}
                  title={platform}
                  allow="encrypted-media; fullscreen; picture-in-picture"
                  allowFullScreen
                  className="mx-auto block h-[78svh] max-h-[720px] w-full max-w-[420px] border-0"
                />
              </div>
              <p className="mt-5 flex items-start gap-2 text-[12px] leading-relaxed text-muted">
                <StarMark size={5} className="mt-1.5 shrink-0 text-gold/60" />
                {t('external.embedNote')}
              </p>
            </article>
          ) : (
            <Notice
              eyebrow={t('external.eyebrow')}
              title={t('external.shortLinkTitle')}
              message={t('external.shortLinkMessage')}
              action={
                <button type="button" className="btn-gold" onClick={() => navigate('/')}>
                  {t('common.backToNiche')}
                </button>
              }
            />
          )
        ) : infoQuery.isPending ? (
          <StarLoader label={t('external.loading')} className="py-24" />
        ) : infoQuery.isError ? (
          <Notice
            eyebrow={t('external.eyebrow')}
            title={unreadable ? t('external.unavailableTitle') : t('external.failedTitle')}
            message={
              unreadable ? t('external.unavailableMessage') : translateError(t, infoQuery.error)
            }
            action={
              <button type="button" className="btn-gold" onClick={() => void infoQuery.refetch()}>
                {t('common.tryAgain')}
              </button>
            }
          />
        ) : info ? (
          <CleanPost info={info} url={url} />
        ) : null}
      </main>
    </div>
  );
}

function CleanPost({ info, url }: { info: ExternalInfo; url: string }) {
  const { t } = useTranslation();
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const platform = info.platform === 'instagram' ? t('external.instagram') : t('external.tiktok');
  const caption = info.description?.trim() ?? '';
  const showCaption = caption.length > 0 && caption !== info.title;

  return (
    <article>
      <div className="flex items-center gap-2">
        <StarMark size={5} className="text-gold/70" />
        <p className="eyebrow">{platform}</p>
      </div>
      <h1 className="mt-3 break-words font-serif text-[26px] leading-tight tracking-[-0.01em] text-fg sm:text-[30px]">
        {info.title}
      </h1>
      <p className="mt-2 text-[12px] text-muted">
        {[
          info.uploader ? t('external.by', { uploader: info.uploader }) : null,
          info.durationSeconds ? formatClock(info.durationSeconds) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>

      <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-black">
        {/* biome-ignore lint/a11y/useMediaCaption: external posts do not expose caption tracks here */}
        <video
          key={info.mediaUrl}
          controls
          playsInline
          preload="metadata"
          poster={info.thumbnail ?? undefined}
          src={apiUrl(info.mediaUrl)}
          className="mx-auto block max-h-[78svh] w-full bg-black object-contain"
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <ShareButton url={url} title={info.title} />
        <DownloadButton id={info.id} qualities={[]} externalUrl={url} />
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11.5px] text-muted transition-colors hover:border-gold/35 hover:text-gold-bright"
        >
          <ExternalLink size={12} strokeWidth={1.8} aria-hidden="true" />
          {t('external.openOriginal')}
        </a>
      </div>

      {showCaption ? (
        <div className="mt-6 border-t border-line-strong">
          <button
            type="button"
            onClick={() => setDescriptionOpen((value) => !value)}
            aria-expanded={descriptionOpen}
            className="flex w-full items-center gap-2 py-3.5 text-left"
          >
            <StarMark size={5} className="text-gold/60" />
            <span className="eyebrow">{t('external.description')}</span>
            <ChevronDown
              size={15}
              strokeWidth={1.6}
              className={cn(
                'ml-auto text-muted transition-transform duration-300',
                descriptionOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>

          {descriptionOpen ? (
            <div className="max-w-3xl whitespace-pre-wrap pb-7 text-[13px] leading-relaxed text-muted">
              {caption}
            </div>
          ) : (
            <p className="line-clamp-3 mb-4 max-w-3xl whitespace-pre-wrap text-[12.5px] leading-relaxed text-muted/75">
              {caption}
            </p>
          )}
        </div>
      ) : null}

      <p className="mt-5 flex items-start gap-2 text-[12px] leading-relaxed text-muted">
        <StarMark size={5} className="mt-1.5 shrink-0 text-gold/60" />
        {t('external.noFeed')}
      </p>
    </article>
  );
}
