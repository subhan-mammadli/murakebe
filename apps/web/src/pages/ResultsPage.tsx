import type {
  ChannelSummary,
  PlaylistSummary,
  SearchDuration,
  SearchResult,
  SearchWhen,
} from '@murakebe/shared';
import { SearchDurationSchema, SearchWhenSchema } from '@murakebe/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Navigate,
  useLocation,
  useNavigate,
  useNavigationType,
  useSearchParams,
} from 'react-router-dom';

import { ChannelRow, ChannelRowSkeleton } from '@/components/ChannelRow';
import { GirihPattern } from '@/components/GirihPattern';
import { LoadMore } from '@/components/LoadMore';
import { Notice } from '@/components/Notice';
import { PlaylistResultCard, PlaylistResultSkeleton } from '@/components/PlaylistResultCard';
import { SearchBar } from '@/components/SearchBar';
import { SearchDurationButton, SearchWhenButton } from '@/components/SearchWhenButton';
import { SiteHeader } from '@/components/SiteHeader';
import { VideoRow, VideoRowSkeleton } from '@/components/VideoRow';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api, shouldRetry } from '@/lib/api';
import { translateError } from '@/lib/errors';
import { parseContentLink, searchTarget } from '@/lib/links';
import { addRecentSearch, clearRecentSearches, useRecentSearches } from '@/lib/recent-searches';
import { uniqueById } from '@/lib/utils';

/** The server returns up to 20 rows per page; the skeleton mirrors that. */
const PAGE_SIZE = 20;
const SKELETON_KEYS = Array.from({ length: PAGE_SIZE }, (_, index) => `s${index}`);

type Mode = 'videos' | 'channels' | 'playlists';

interface SearchPage {
  videos: SearchResult[];
  channels: ChannelSummary[];
  playlists: PlaylistSummary[];
  continuation: string | null;
}

const SCROLL_PREFIX = 'murakebe:search-scroll:';

function scrollStorageKey(locationKey: string): string {
  return `${SCROLL_PREFIX}${locationKey}`;
}

export function ResultsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const recentSearches = useRecentSearches();

  const query = (params.get('q') ?? '').trim();
  const typeParam = params.get('type');
  const mode: Mode =
    typeParam === 'channels' ? 'channels' : typeParam === 'playlists' ? 'playlists' : 'videos';
  const parsedWhen = SearchWhenSchema.safeParse(params.get('when'));
  const when: SearchWhen = parsedWhen.success ? parsedWhen.data : 'any';
  const parsedDuration = SearchDurationSchema.safeParse(params.get('duration'));
  const duration: SearchDuration = parsedDuration.success ? parsedDuration.data : 'any';
  useDocumentTitle(query ? `${query} — murakebe` : 'murakebe');

  const appliedWhen = mode === 'videos' ? when : 'any';
  const appliedDuration = mode === 'videos' ? duration : 'any';

  const search = useInfiniteQuery({
    queryKey: ['search', mode, query, appliedWhen, appliedDuration],
    queryFn: async ({ pageParam }): Promise<SearchPage> => {
      if (mode === 'channels') {
        const response = await api.searchChannels(query, pageParam);
        return {
          videos: [],
          channels: response.results,
          playlists: [],
          continuation: response.continuation,
        };
      }
      if (mode === 'playlists') {
        const response = await api.searchPlaylists(query, pageParam);
        return {
          videos: [],
          channels: [],
          playlists: response.results,
          continuation: response.continuation,
        };
      }
      const response = await api.search(query, pageParam, undefined, when, duration);
      return {
        videos: response.results,
        channels: [],
        playlists: [],
        continuation: response.continuation,
      };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.continuation,
    enabled: query.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: shouldRetry,
  });

  // Scroll memory: new queries start at the top instantly; back/forward
  // restores the exact position once the first page for that entry is ready.
  const restoreTargetRef = useRef<number | null>(null);
  const restoreKeyRef = useRef<string | null>(null);
  const restoringRef = useRef(false);
  const tabRefs = useRef<Record<Mode, HTMLButtonElement | null>>({
    videos: null,
    channels: null,
    playlists: null,
  });

  useEffect(() => {
    const key = scrollStorageKey(location.key);
    const onScroll = () => {
      if (restoringRef.current) return;
      try {
        sessionStorage.setItem(key, String(window.scrollY));
      } catch {
        // Storage can be unavailable; scrolling still works without memory.
      }
    };

    if (navigationType === 'POP') {
      let saved = 0;
      try {
        const raw = sessionStorage.getItem(key);
        const parsed = raw == null ? 0 : Number(raw);
        saved = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      } catch {
        saved = 0;
      }
      restoreTargetRef.current = saved;
      restoreKeyRef.current = saved > 0 ? location.key : null;
      restoringRef.current = saved > 0;
    } else {
      restoreTargetRef.current = null;
      restoreKeyRef.current = null;
      restoringRef.current = false;
      try {
        sessionStorage.setItem(key, '0');
      } catch {
        // ignore
      }
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [location.key, navigationType]);

  useEffect(() => {
    if (restoreTargetRef.current === null || restoreKeyRef.current !== location.key) return;
    // Wait until the first page settles so the list has its real height.
    if (search.isPending) return;
    const target = restoreTargetRef.current;
    restoreTargetRef.current = null;
    restoreKeyRef.current = null;
    let first = 0;
    let second = 0;
    first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        window.scrollTo({ top: target, left: 0, behavior: 'instant' as ScrollBehavior });
        restoringRef.current = false;
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [search.isPending, location.key]);

  // Remember the query once its first page has loaded; stored locally.
  useEffect(() => {
    if (!query || !search.isSuccess) return;
    addRecentSearch(query);
  }, [query, search.isSuccess]);

  // A pasted link should never become a YouTube search query.
  if (parseContentLink(query)) {
    return <Navigate to={searchTarget(query)} replace />;
  }

  if (!query) {
    return <Navigate to="/" replace />;
  }

  const updateParams = (patch?: {
    q?: string;
    mode?: Mode;
    when?: SearchWhen;
    duration?: SearchDuration;
  }) => {
    const nextQuery = patch?.q ?? query;
    const nextMode = patch?.mode ?? mode;
    const nextWhen = patch?.when ?? when;
    const nextDuration = patch?.duration ?? duration;
    const next = new URLSearchParams();
    next.set('q', nextQuery);
    if (nextMode !== 'videos') next.set('type', nextMode);
    if (nextWhen !== 'any') next.set('when', nextWhen);
    if (nextDuration !== 'any') next.set('duration', nextDuration);
    setParams(next);
  };

  const runSearch = (next: string) => {
    const trimmed = next.trim();
    if (!trimmed) return;
    // A pasted link leaves search entirely.
    if (parseContentLink(trimmed)) {
      navigate(searchTarget(trimmed));
      return;
    }
    // Every new search starts from "All" filters, in the current tab.
    updateParams({ q: trimmed, when: 'any', duration: 'any' });
  };

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    updateParams({ mode: next });
  };

  const clearFilters = () => {
    updateParams({ when: 'any', duration: 'any' });
  };

  const placeholder =
    mode === 'channels'
      ? t('search.placeholderChannels')
      : mode === 'playlists'
        ? t('search.placeholderPlaylists')
        : t('search.placeholder');

  const modes: Array<{ value: Mode; label: string }> = [
    { value: 'videos', label: t('search.videos') },
    { value: 'channels', label: t('search.channels') },
    { value: 'playlists', label: t('search.playlists') },
  ];

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % modes.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + modes.length) % modes.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = modes.length - 1;
    }
    if (nextIndex == null) return;
    event.preventDefault();
    const nextMode = modes[nextIndex]?.value;
    if (!nextMode) return;
    switchMode(nextMode);
    tabRefs.current[nextMode]?.focus();
  };

  const pages = search.data?.pages ?? [];
  const videos = uniqueById(pages.flatMap((page) => page.videos));
  const channels = uniqueById(pages.flatMap((page) => page.channels));
  const playlists = uniqueById(pages.flatMap((page) => page.playlists));
  const count =
    mode === 'channels' ? channels.length : mode === 'playlists' ? playlists.length : videos.length;

  const countLabel =
    !search.data || count === 0
      ? ''
      : search.hasNextPage
        ? t('search.loadedCount', { count })
        : mode === 'channels'
          ? t('search.channelCount', { count })
          : mode === 'playlists'
            ? t('search.playlistCount', { count })
            : t('search.resultCount', { count });

  const liveMessage = search.isPending
    ? t('search.searching')
    : search.isError && !search.data
      ? t('search.unavailableMessage')
      : !search.data
        ? ''
        : count === 0
          ? t('search.noResultsAnnounce', { query })
          : countLabel;

  const filtersActive = when !== 'any' || duration !== 'any';
  const filteredEmpty = count === 0 && mode === 'videos' && filtersActive;

  const queryWords = query.split(/\s+/).filter(Boolean);
  const querySuggestions: string[] = [];
  if (queryWords.length > 1) {
    const withoutLast = queryWords.slice(0, -1).join(' ');
    const firstWord = queryWords[0];
    if (withoutLast && withoutLast.toLocaleLowerCase() !== query.toLocaleLowerCase()) {
      querySuggestions.push(withoutLast);
    }
    if (firstWord && firstWord.toLocaleLowerCase() !== query.toLocaleLowerCase()) {
      querySuggestions.push(firstWord);
    }
  }
  const recent = recentSearches
    .filter((entry) => entry.toLocaleLowerCase() !== query.toLocaleLowerCase())
    .slice(0, 5);

  const emptyAction = (
    <div className="search-empty-actions">
      {filteredEmpty ? (
        <button type="button" className="nisbet-btn nisbet-btn--primary" onClick={clearFilters}>
          {t('search.clearFilters')}
        </button>
      ) : (
        <button
          type="button"
          className="nisbet-btn nisbet-btn--primary"
          onClick={() => navigate('/')}
        >
          {t('common.startOver')}
        </button>
      )}

      <div className="search-suggestions">
        <p className="search-suggestion-label">{t('search.suggestionsLabel')}</p>
        <div className="search-suggestion-group">
          {modes
            .filter((item) => item.value !== mode)
            .map((item) => (
              <button
                key={item.value}
                type="button"
                className="nisbet-chip search-suggestion-chip"
                onClick={() => switchMode(item.value)}
              >
                {item.value === 'videos'
                  ? t('search.tryVideos')
                  : item.value === 'channels'
                    ? t('search.tryChannels')
                    : t('search.tryPlaylists')}
              </button>
            ))}
          {querySuggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="nisbet-chip search-suggestion-chip"
              onClick={() => runSearch(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>

      {recent.length > 0 ? (
        <div className="search-suggestions">
          <div className="search-recent-head">
            <p className="search-suggestion-label">{t('search.recentLabel')}</p>
            <button
              type="button"
              className="search-recent-clear"
              onClick={() => clearRecentSearches()}
            >
              {t('search.clearRecent')}
            </button>
          </div>
          <div className="search-suggestion-group">
            {recent.map((term) => (
              <button
                key={term}
                type="button"
                className="nisbet-chip search-suggestion-chip"
                onClick={() => runSearch(term)}
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );

  const emptyTitle = filteredEmpty
    ? t('search.emptyFilteredTitle', { query })
    : t('search.emptyTitle', { query });
  const emptyMessage = filteredEmpty
    ? t('search.emptyFiltered')
    : mode === 'channels'
      ? t('search.emptyChannels')
      : mode === 'playlists'
        ? t('search.emptyPlaylists')
        : t('search.emptyVideos');

  return (
    <div className="relative flex min-h-svh flex-col overflow-x-clip">
      <GirihPattern />
      <SiteHeader>
        <SearchBar
          value={query}
          onSubmit={runSearch}
          onClear={() => navigate('/')}
          onEmptySubmit={() => navigate('/')}
          compact
          className="max-w-[560px]"
          placeholder={placeholder}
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
        <div role="status" aria-live="polite" aria-atomic="true" className="nisbet-sr-only">
          {liveMessage}
        </div>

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
          {countLabel ? (
            <p
              className="nisbet-nums"
              style={{ margin: 0, fontSize: 11, color: 'var(--nb-text-secondary)' }}
            >
              {countLabel}
            </p>
          ) : null}
        </div>

        <div className="search-toolbar">
          <div
            className="nisbet-tabs search-tabs"
            role="tablist"
            aria-label={t('search.typeLabel')}
          >
            {modes.map((item, index) => (
              <button
                key={item.value}
                ref={(node) => {
                  tabRefs.current[item.value] = node;
                }}
                id={`search-tab-${item.value}`}
                type="button"
                role="tab"
                aria-selected={mode === item.value}
                aria-controls="search-results-panel"
                tabIndex={mode === item.value ? 0 : -1}
                onClick={() => switchMode(item.value)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
                className={mode === item.value ? 'nisbet-tab nisbet-tab--active' : 'nisbet-tab'}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="search-filters">
            <SearchWhenButton
              value={when}
              onChange={(next) => updateParams({ when: next })}
              disabled={mode !== 'videos'}
              disabledHint={mode !== 'videos' ? t('search.filtersVideosOnly') : undefined}
            />
            {mode === 'videos' ? (
              <SearchDurationButton
                value={duration}
                onChange={(next) => updateParams({ duration: next })}
              />
            ) : null}
          </div>
        </div>

        <div
          style={{
            height: 1,
            width: '100%',
            background: 'var(--nb-divider)',
            marginBottom: 24,
          }}
        />

        <div
          id="search-results-panel"
          role="tabpanel"
          aria-labelledby={`search-tab-${mode}`}
          aria-busy={search.isFetching}
        >
          {search.isPending ? (
            <div role="status" aria-busy="true" aria-label={t('search.searching')}>
              <div
                className={
                  mode === 'channels' ? 'search-grid search-grid--channels' : 'search-grid'
                }
              >
                {SKELETON_KEYS.map((key) =>
                  mode === 'channels' ? (
                    <ChannelRowSkeleton key={key} />
                  ) : mode === 'playlists' ? (
                    <PlaylistResultSkeleton key={key} />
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
              title={emptyTitle}
              message={emptyMessage}
              action={emptyAction}
            />
          ) : (
            <>
              <div
                className={
                  mode === 'channels' ? 'search-grid search-grid--channels' : 'search-grid'
                }
              >
                {mode === 'channels'
                  ? channels.map((channel, index) => (
                      <ChannelRow
                        key={channel.id}
                        channel={channel}
                        enterDelay={index < 8 ? index * 22 : 0}
                      />
                    ))
                  : mode === 'playlists'
                    ? playlists.map((playlist, index) => (
                        <PlaylistResultCard
                          key={playlist.id}
                          playlist={playlist}
                          enterDelay={index < 8 ? index * 22 : 0}
                        />
                      ))
                    : videos.map((result, index) => (
                        <VideoRow
                          key={result.id}
                          result={result}
                          enterDelay={index < 8 ? index * 22 : 0}
                        />
                      ))}
              </div>
              {search.hasNextPage ? (
                <LoadMore
                  loading={search.isFetchingNextPage}
                  failed={search.isFetchNextPageError}
                  onClick={() => void search.fetchNextPage()}
                />
              ) : (
                <div className="nisbet-mono search-end-line">
                  <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
                  <span>{t('search.endOfResults')}</span>
                  <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
