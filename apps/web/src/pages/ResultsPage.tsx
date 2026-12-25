import type { ChannelSummary, SearchResult, SearchWhen } from '@murakebe/shared';
import { SearchWhenSchema } from '@murakebe/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';

import { ChannelRow, ChannelRowSkeleton } from '@/components/ChannelRow';
import { GirihPattern } from '@/components/GirihPattern';
import { LoadMore } from '@/components/LoadMore';
import { Notice } from '@/components/Notice';
import { SearchBar } from '@/components/SearchBar';
import { SearchWhenButton } from '@/components/SearchWhenButton';
import { SiteHeader } from '@/components/SiteHeader';
import { VideoRow, VideoRowSkeleton } from '@/components/VideoRow';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api, shouldRetry } from '@/lib/api';
import { translateError } from '@/lib/errors';
import { parseContentLink, searchTarget } from '@/lib/links';
import { uniqueById } from '@/lib/utils';

const SKELETON_KEYS = ['one', 'two', 'three', 'four', 'five'];

type Mode = 'videos' | 'channels';

interface SearchPage {
  videos: SearchResult[];
  channels: ChannelSummary[];
  continuation: string | null;
}

export function ResultsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const query = (params.get('q') ?? '').trim();
  const mode: Mode = params.get('type') === 'channels' ? 'channels' : 'videos';
  const parsedWhen = SearchWhenSchema.safeParse(params.get('when'));
  const when: SearchWhen = parsedWhen.success ? parsedWhen.data : 'any';
  useDocumentTitle(query ? `${query} — murakebe` : 'murakebe');

  const search = useInfiniteQuery({
    queryKey: ['search', mode, query, when],
    queryFn: async ({ pageParam }): Promise<SearchPage> => {
      if (mode === 'channels') {
        const response = await api.searchChannels(query, pageParam);
        return { videos: [], channels: response.results, continuation: response.continuation };
      }
      const response = await api.search(query, pageParam, undefined, when);
      return { videos: response.results, channels: [], continuation: response.continuation };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.continuation,
    enabled: query.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: shouldRetry,
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset scroll on a new query or mode
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [query, mode]);

  const setWhen = (next: SearchWhen) => {
    if (next === when) return;
    setParams(
      next === 'any'
        ? { q: query, ...(mode === 'channels' ? { type: 'channels' } : {}) }
        : { q: query, ...(mode === 'channels' ? { type: 'channels' } : {}), when: next },
    );
  };

  // A pasted link should never become a YouTube search query.
  if (parseContentLink(query)) {
    return <Navigate to={searchTarget(query)} replace />;
  }

  if (!query) {
    return <Navigate to="/" replace />;
  }

  const runSearch = (next: string) => {
    // A pasted link leaves search entirely.
    if (parseContentLink(next)) {
      navigate(searchTarget(next));
      return;
    }
    // Every new search starts from "All", as decided in the feature plan.
    setParams(mode === 'channels' ? { q: next, type: 'channels' } : { q: next });
  };

  const switchMode = (next: Mode) => {
    setParams(
      next === 'channels'
        ? { q: query, type: 'channels' }
        : { q: query, ...(when !== 'any' ? { when } : {}) },
    );
  };

  const modes: Array<{ value: Mode; label: string }> = [
    { value: 'videos', label: t('search.videos') },
    { value: 'channels', label: t('search.channels') },
  ];

  const pages = search.data?.pages ?? [];
  const videos = uniqueById(pages.flatMap((page) => page.videos));
  const channels = uniqueById(pages.flatMap((page) => page.channels));
  const count = mode === 'channels' ? channels.length : videos.length;
  const countLabel =
    mode === 'channels' ? t('search.channelCount', { count }) : t('search.resultCount', { count });

  return (
    <div className="relative flex min-h-svh flex-col overflow-x-clip">
      <GirihPattern />
      <SiteHeader>
        <SearchBar
          value={query}
          onSubmit={runSearch}
          compact
          className="max-w-[560px]"
          placeholder={
            mode === 'channels' ? t('search.placeholderChannels') : t('search.placeholder')
          }
        />
      </SiteHeader>

      <main
        style={{
          position: 'relative',
          width: 'min(1280px, 100% - 32px)',
          marginInline: 'auto',
          flex: 1,
          paddingBottom: 48,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 12,
            paddingTop: 32,
            paddingBottom: 16,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <p className="nisbet-overline" style={{ margin: 0 }}>
              {t('search.eyebrow')}
            </p>
            <h1
              style={{
                margin: '8px 0 0',
                maxWidth: '46rem',
                overflowWrap: 'anywhere',
                fontSize: 'clamp(24px, 4vw, 34px)',
                fontWeight: 600,
                letterSpacing: '-0.015em',
                lineHeight: 1.2,
                color: 'var(--nb-text-primary)',
              }}
            >
              “{query}”
            </h1>
          </div>
          {search.data ? (
            <p className="nisbet-nums" style={{ fontSize: 11, color: 'var(--nb-text-secondary)' }}>
              {countLabel}
            </p>
          ) : null}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            paddingBottom: 20,
          }}
        >
          <div className="nisbet-tabs" role="tablist" aria-label={t('search.typeLabel')}>
            {modes.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={mode === item.value}
                onClick={() => switchMode(item.value)}
                className={mode === item.value ? 'nisbet-tab nisbet-tab--active' : 'nisbet-tab'}
              >
                {item.label}
              </button>
            ))}
          </div>
          <SearchWhenButton value={when} onChange={setWhen} disabled={mode === 'channels'} />
          {mode === 'videos' && when !== 'any' ? (
            <p style={{ fontSize: 11, color: 'var(--nb-text-secondary)' }}>
              {t('search.whenApplied')}
            </p>
          ) : null}
        </div>

        <div
          style={{ height: 1, width: '100%', background: 'var(--nb-divider)', marginBottom: 24 }}
        />

        {search.isPending ? (
          <div role="status" aria-busy="true" aria-label={t('search.searching')}>
            <div
              style={{
                display: 'grid',
                gap: 24,
                gridTemplateColumns:
                  mode === 'channels' ? '1fr' : 'repeat(auto-fill, minmax(min(320px, 100%), 1fr))',
              }}
            >
              {SKELETON_KEYS.map((key) =>
                mode === 'channels' ? (
                  <ChannelRowSkeleton key={key} />
                ) : (
                  <VideoRowSkeleton key={key} />
                ),
              )}
            </div>
          </div>
        ) : search.isError && !search.data ? (
          <Notice
            eyebrow={t('search.unavailableEyebrow')}
            title={t('search.unavailableTitle')}
            message={translateError(t, search.error)}
            action={
              <button
                type="button"
                className="nisbet-btn nisbet-btn--primary"
                onClick={() => search.refetch()}
              >
                {t('common.tryAgain')}
              </button>
            }
          />
        ) : count === 0 ? (
          <Notice
            eyebrow={t('search.emptyEyebrow')}
            title={t('search.emptyTitle', { query })}
            message={mode === 'channels' ? t('search.emptyChannels') : t('search.emptyVideos')}
            action={
              <button
                type="button"
                className="nisbet-btn nisbet-btn--primary"
                onClick={() => navigate('/')}
              >
                {t('common.startOver')}
              </button>
            }
          />
        ) : (
          <>
            <div
              style={{
                display: 'grid',
                gap: mode === 'channels' ? 16 : 24,
                gridTemplateColumns:
                  mode === 'channels' ? '1fr' : 'repeat(auto-fill, minmax(min(320px, 100%), 1fr))',
              }}
            >
              {mode === 'channels'
                ? channels.map((channel) => <ChannelRow key={channel.id} channel={channel} />)
                : videos.map((result) => <VideoRow key={result.id} result={result} />)}
            </div>
            {search.hasNextPage ? (
              <LoadMore
                loading={search.isFetchingNextPage}
                failed={search.isFetchNextPageError}
                onClick={() => void search.fetchNextPage()}
              />
            ) : (
              <div
                className="nisbet-mono"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 12,
                  padding: '48px 0',
                  fontSize: 9,
                  letterSpacing: '0.26em',
                  textTransform: 'uppercase',
                  color: 'var(--nb-text-secondary)',
                }}
              >
                <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
                <span>{t('search.endOfResults')}</span>
                <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
