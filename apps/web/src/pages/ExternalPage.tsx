import type { ExternalInfo } from '@murakebe/shared';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ExternalLink } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { DownloadButton } from '@/components/DownloadButton';
import { GirihPattern } from '@/components/GirihPattern';
import { Notice } from '@/components/Notice';
import { Chamfer } from '@/components/nisbet';
import { DISPLAY_FONT } from '@/components/PageShell';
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
import { formatClock } from '@/lib/utils';

function ExternalShell({ search, children }: { search: ReactNode; children: ReactNode }) {
  return (
    <div className="relative flex min-h-svh flex-col overflow-x-clip">
      <GirihPattern />
      <SiteHeader back>{search}</SiteHeader>
      <main
        style={{
          position: 'relative',
          width: 'min(860px, 100% - 32px)',
          marginInline: 'auto',
          flex: 1,
          padding: 'clamp(24px, 4vw, 40px) 0 48px',
        }}
      >
        {children}
      </main>
    </div>
  );
}

function PostTitle({ overline, title }: { overline: string; title: string }) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <StarMark size={5} className="gold-text" aria-hidden="true" />
        <p className="nisbet-overline" style={{ margin: 0 }}>
          {overline}
        </p>
      </div>
      <h1
        style={{
          margin: '10px 0 0',
          fontFamily: DISPLAY_FONT,
          fontSize: 'clamp(24px, 4.2vw, 32px)',
          fontWeight: 700,
          letterSpacing: '-0.02em',
          lineHeight: 1.15,
          color: 'var(--nb-text-primary)',
          overflowWrap: 'anywhere',
        }}
      >
        {title}
      </h1>
    </>
  );
}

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

  const search = (
    <SearchBar
      onSubmit={runSearch}
      compact
      className="max-w-[520px]"
      placeholder={t('common.search')}
    />
  );

  if (!url) {
    return (
      <ExternalShell search={search}>
        <Notice
          eyebrow={t('external.eyebrow')}
          title={t('external.unavailableTitle')}
          message={t('external.unavailableMessage')}
          action={
            <button
              type="button"
              className="nisbet-btn nisbet-btn--primary"
              onClick={() => navigate('/')}
            >
              {t('common.backToNiche')}
            </button>
          }
        />
      </ExternalShell>
    );
  }

  let content: ReactNode;
  if (native) {
    if (infoQuery.isPending) {
      content = <StarLoader label={t('external.loading')} className="py-24" />;
    } else if (info) {
      content = <CleanPost info={info} url={url} />;
    } else if (resolvedQuery.isPending) {
      content = <StarLoader label={t('external.loading')} className="py-24" />;
    } else if (embedUrl) {
      content = (
        <article>
          <PostTitle overline={t('external.eyebrow')} title={platform} />
          <div style={{ width: 'min(424px, 100%)', margin: '20px auto 0' }}>
            <Chamfer c={14} line="var(--nb-hairline)" surface="#000000" innerClassName="p-0">
              <div style={{ background: '#000000' }}>
                <iframe
                  src={embedUrl}
                  title={platform}
                  allow="encrypted-media; fullscreen; picture-in-picture"
                  allowFullScreen
                  style={{
                    display: 'block',
                    width: '100%',
                    height: '78svh',
                    maxHeight: 720,
                    border: 0,
                  }}
                />
              </div>
            </Chamfer>
          </div>
          <p className="external-note">
            <StarMark size={5} className="gold-text" aria-hidden="true" />
            <span>{t('external.embedNote')}</span>
          </p>
        </article>
      );
    } else {
      content = (
        <Notice
          eyebrow={t('external.eyebrow')}
          title={t('external.shortLinkTitle')}
          message={t('external.shortLinkMessage')}
          action={
            <button
              type="button"
              className="nisbet-btn nisbet-btn--primary"
              onClick={() => navigate('/')}
            >
              {t('common.backToNiche')}
            </button>
          }
        />
      );
    }
  } else if (infoQuery.isPending) {
    content = <StarLoader label={t('external.loading')} className="py-24" />;
  } else if (infoQuery.isError) {
    content = (
      <Notice
        eyebrow={t('external.eyebrow')}
        title={unreadable ? t('external.unavailableTitle') : t('external.failedTitle')}
        message={unreadable ? t('external.unavailableMessage') : translateError(t, infoQuery.error)}
        action={
          <button
            type="button"
            className="nisbet-btn nisbet-btn--primary"
            onClick={() => void infoQuery.refetch()}
          >
            {t('common.tryAgain')}
          </button>
        }
      />
    );
  } else if (info) {
    content = <CleanPost info={info} url={url} />;
  }

  return <ExternalShell search={search}>{content}</ExternalShell>;
}

function CleanPost({ info, url }: { info: ExternalInfo; url: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const native = isNative();
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const captionId = useId();
  const platform = info.platform === 'instagram' ? t('external.instagram') : t('external.tiktok');
  const caption = info.description?.trim() ?? '';
  const showCaption = caption.length > 0 && caption !== info.title;
  const meta = [
    info.uploader ? t('external.by', { uploader: info.uploader }) : null,
    info.durationSeconds ? formatClock(info.durationSeconds) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <article>
      <PostTitle overline={platform} title={info.title} />

      {meta ? (
        <p
          className="nisbet-mono nisbet-nums"
          style={{
            margin: '10px 0 0',
            fontSize: 11.5,
            letterSpacing: '0.02em',
            lineHeight: 1.6,
            color: 'var(--nb-text-secondary)',
            overflowWrap: 'anywhere',
          }}
        >
          {meta}
        </p>
      ) : null}

      <div style={{ marginTop: 20 }}>
        <Chamfer c={14} line="var(--nb-hairline)" surface="#000000" innerClassName="p-0">
          <div style={{ background: '#000000' }}>
            {/* biome-ignore lint/a11y/useMediaCaption: external posts do not expose caption tracks here */}
            <video
              key={info.mediaUrl}
              controls
              playsInline
              preload="metadata"
              poster={info.thumbnail ?? undefined}
              src={apiUrl(info.mediaUrl)}
              style={{
                display: 'block',
                width: '100%',
                maxHeight: '78svh',
                objectFit: 'contain',
                background: '#000000',
              }}
            />
          </div>
        </Chamfer>
      </div>

      <div className="external-actions">
        <ShareButton url={url} title={info.title} />
        <DownloadButton id={info.id} qualities={[]} externalUrl={url} />
        {native ? (
          <button
            type="button"
            onClick={() => navigate(`/browser?url=${encodeURIComponent(url)}`)}
            className="nisbet-btn nisbet-btn--secondary"
          >
            <span>
              <ExternalLink size={13} strokeWidth={1.8} aria-hidden="true" />
              <span>{t('external.openOriginal')}</span>
            </span>
          </button>
        ) : (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="nisbet-btn nisbet-btn--secondary"
          >
            <span>
              <ExternalLink size={13} strokeWidth={1.8} aria-hidden="true" />
              <span>{t('external.openOriginal')}</span>
            </span>
          </a>
        )}
      </div>

      {showCaption ? (
        <Chamfer
          c={10}
          line="var(--nb-hairline)"
          surface="var(--nb-bg-elevated)"
          innerClassName="p-0"
          style={{ marginTop: 20 }}
        >
          <button
            type="button"
            onClick={() => setDescriptionOpen((value) => !value)}
            aria-expanded={descriptionOpen}
            aria-controls={captionId}
            className="external-caption-toggle"
          >
            <StarMark size={5} className="gold-text" aria-hidden="true" />
            <span className="nisbet-overline" style={{ margin: 0 }}>
              {t('external.description')}
            </span>
            <ChevronDown
              size={15}
              strokeWidth={1.6}
              className="external-caption-chevron"
              aria-hidden="true"
            />
          </button>

          {descriptionOpen ? (
            <p id={captionId} className="external-caption-body">
              {caption}
            </p>
          ) : (
            <p id={captionId} className="external-caption-preview">
              {caption}
            </p>
          )}
        </Chamfer>
      ) : null}

      <p className="external-note">
        <StarMark size={5} className="gold-text" aria-hidden="true" />
        <span>{t('external.noFeed')}</span>
      </p>
    </article>
  );
}
