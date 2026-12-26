import type { ChannelPage as ChannelPageData, SearchResult } from '@murakebe/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Loader2, Lock } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { GirihPattern } from '@/components/GirihPattern';
import { LoadMore } from '@/components/LoadMore';
import { Notice } from '@/components/Notice';
import { Chamfer, chamferPolygon, OCTAGON, Octagon } from '@/components/nisbet';
import { StarDivider } from '@/components/Ornament';
import { DISPLAY_FONT, Panel } from '@/components/PageShell';
import { PlaylistCard } from '@/components/PlaylistCard';
import { SearchBar } from '@/components/SearchBar';
import { SiteHeader } from '@/components/SiteHeader';
import { StarMark } from '@/components/StarMark';
import { VideoRow, VideoRowSkeleton } from '@/components/VideoRow';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api, shouldRetry } from '@/lib/api';
import { addBlockedChannel, hasPassword, useBlocking, verifyBlockPassword } from '@/lib/blocking';
import { translateError } from '@/lib/errors';
import { useKids } from '@/lib/kids';
import { searchTarget } from '@/lib/links';
import { cn, uniqueById } from '@/lib/utils';

const SKELETON_KEYS = ['one', 'two', 'three'];

type ChannelTab = 'videos' | 'shorts' | 'posts' | 'playlists';

interface ChannelFeedPage {
  /** Present on the first page only; later pages reuse it. */
  channel: ChannelPageData | null;
  videos: SearchResult[];
  continuation: string | null;
}

function ShortCard({ short }: { short: SearchResult }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={() => navigate(`/watch/${encodeURIComponent(short.id)}`)}
      className="search-result-card channel-short"
    >
      <span className="search-result-card-inner channel-short-inner">
        <span className="channel-short-thumb">
          {!failed && short.thumbnail ? (
            <img
              src={short.thumbnail}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setFailed(true)}
              className="channel-short-img"
            />
          ) : (
            <StarMark size={18} className="gold-text" />
          )}
          <span
            className="nisbet-badge nisbet-on-media"
            style={{ position: 'absolute', insetInlineStart: 8, top: 8 }}
          >
            {t('channel.shorts')}
          </span>
        </span>
        <span className="channel-short-body">
          <span className="channel-short-title">{short.title}</span>
          {short.viewsText ? (
            <span className="channel-short-meta nisbet-nums">{short.viewsText}</span>
          ) : null}
        </span>
      </span>
    </button>
  );
}

export function ChannelPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const blocking = useBlocking();
  const kids = useKids();
  const [tab, setTab] = useState<ChannelTab>('videos');
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockPassword, setBlockPassword] = useState('');
  const [blockError, setBlockError] = useState<string | null>(null);
  const [blockBusy, setBlockBusy] = useState(false);
  const tabRefs = useRef<Partial<Record<ChannelTab, HTMLButtonElement | null>>>({});

  const channelQuery = useInfiniteQuery({
    queryKey: ['channel', id],
    queryFn: async ({ pageParam }): Promise<ChannelFeedPage> => {
      if (pageParam) {
        const page = await api.channelVideos(id, pageParam);
        return { channel: null, videos: page.videos, continuation: page.continuation };
      }
      const first = await api.channel(id);
      return { channel: first, videos: first.videos, continuation: first.videosContinuation };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.continuation,
    enabled: id.length > 0,
    staleTime: 10 * 60 * 1000,
    retry: shouldRetry,
  });

  const pages = channelQuery.data?.pages ?? [];
  const channel = pages[0]?.channel ?? null;
  const videos = uniqueById(pages.flatMap((page) => page.videos)).map((video) =>
    video.channel.name === '' && channel
      ? {
          ...video,
          channel: { id: channel.id, name: channel.name, avatar: channel.avatar },
        }
      : video,
  );
  useDocumentTitle(channel ? `${channel.name} — murakebe` : 'murakebe');

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset scroll, tab and block form on a new channel
  useEffect(() => {
    window.scrollTo(0, 0);
    setTab('videos');
    setBlockOpen(false);
    setBlockPassword('');
    setBlockError(null);
  }, [id]);

  const runSearch = (query: string) => {
    navigate(searchTarget(query));
  };

  const startChannelBlock = () => {
    setBlockError(null);
    if (!hasPassword(blocking)) {
      setBlockError(t('channel.blockNeedPassword'));
      return;
    }
    setBlockPassword('');
    setBlockOpen(true);
  };

  const confirmChannelBlock = async (event: FormEvent) => {
    event.preventDefault();
    if (!channel) return;
    setBlockError(null);
    setBlockBusy(true);
    try {
      const ok = await verifyBlockPassword(blockPassword);
      if (!ok) {
        setBlockError(t('parent.wrongPassword'));
        return;
      }
      addBlockedChannel({ id: channel.id, name: channel.name });
      setBlockOpen(false);
      setBlockPassword('');
      navigate('/');
    } catch {
      setBlockError(t('parent.cryptoError'));
    } finally {
      setBlockBusy(false);
    }
  };

  const tabs: Array<{ value: ChannelTab; label: string; count: number }> = [
    {
      value: 'videos',
      label: t('channel.videos'),
      count: videos.length,
    },
    ...(channel && channel.shorts.length > 0
      ? [
          {
            value: 'shorts' as const,
            label: t('channel.shorts'),
            count: channel.shorts.length,
          },
        ]
      : []),
    ...(channel && channel.posts.length > 0
      ? [
          {
            value: 'posts' as const,
            label: t('channel.posts'),
            count: channel.posts.length,
          },
        ]
      : []),
    ...(channel && channel.playlists.length > 0
      ? [
          {
            value: 'playlists' as const,
            label: t('channel.playlists'),
            count: channel.playlists.length,
          },
        ]
      : []),
  ];

  // Some channels (and the on-device server before it supports playlists) send
  // none. Do not offer an empty tab strip.
  const showTabs =
    (channel?.playlists.length ?? 0) > 0 ||
    (channel?.shorts.length ?? 0) > 0 ||
    (channel?.posts.length ?? 0) > 0;

  // A tab selected on one channel may not exist on the next one.
  const activeTab: ChannelTab = tabs.some((item) => item.value === tab) ? tab : 'videos';

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 1;
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? tabs.length - 1
          : (index + step + tabs.length) % tabs.length;
    const next = tabs[nextIndex];
    if (!next) return;
    setTab(next.value);
    tabRefs.current[next.value]?.focus();
  };

  const content = channel ? (
    activeTab === 'playlists' && channel.playlists.length > 0 ? (
      <>
        <div className="channel-playlist-grid" style={{ marginTop: 20 }}>
          {channel.playlists.map((playlist) => (
            <PlaylistCard key={playlist.id} playlist={playlist} />
          ))}
        </div>
        <div
          className="nisbet-mono search-end-line"
          style={{ padding: '40px 0 0', fontSize: 10.5 }}
        >
          <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
          <span>{t('channel.playlistCount', { count: channel.playlists.length })}</span>
          <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
        </div>
      </>
    ) : activeTab === 'shorts' && channel.shorts.length > 0 ? (
      <>
        <div className="channel-shorts-grid" style={{ marginTop: 20 }}>
          {channel.shorts.map((short) => (
            <ShortCard key={short.id} short={short} />
          ))}
        </div>
        <div
          className="nisbet-mono search-end-line"
          style={{ padding: '40px 0 0', fontSize: 10.5 }}
        >
          <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
          <span>{t('channel.shorts')}</span>
          <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
        </div>
      </>
    ) : activeTab === 'posts' ? (
      <div className="channel-posts" style={{ marginTop: 20 }}>
        {channel.posts.map((post) => (
          <article key={post.id}>
            <Chamfer
              c={10}
              line="var(--nb-hairline-slate)"
              surface="var(--nb-bg-elevated)"
              innerClassName="p-4 sm:p-5"
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontFamily: 'var(--nb-font-mono)',
                  fontSize: 10.5,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  color: 'var(--nb-text-secondary)',
                }}
              >
                <span>{post.publishedText ?? ''}</span>
                {post.likesText ? (
                  <span className="nisbet-nums">{`♥ ${post.likesText}`}</span>
                ) : null}
              </div>
              {post.text ? (
                <p
                  style={{
                    margin: '10px 0 0',
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                    fontSize: 13,
                    lineHeight: 1.7,
                    color: 'var(--nb-text-primary)',
                  }}
                >
                  {post.text}
                </p>
              ) : null}
              {post.thumbnail ? (
                <img
                  src={post.thumbnail}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  style={{
                    display: 'block',
                    marginTop: 12,
                    width: '100%',
                    maxHeight: 320,
                    objectFit: 'cover',
                    clipPath: chamferPolygon(6),
                  }}
                />
              ) : null}
            </Chamfer>
          </article>
        ))}
      </div>
    ) : videos.length === 0 ? (
      <Notice
        eyebrow={t('channel.emptyEyebrow')}
        title={t('channel.emptyTitle')}
        message={t('channel.emptyMessage')}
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
    ) : (
      <>
        <div className="search-grid" style={{ marginTop: 20 }}>
          {videos.map((video) => (
            <VideoRow key={video.id} result={video} />
          ))}
        </div>
        {channelQuery.hasNextPage ? (
          <LoadMore
            loading={channelQuery.isFetchingNextPage}
            failed={channelQuery.isFetchNextPageError}
            onClick={() => void channelQuery.fetchNextPage()}
          />
        ) : (
          <div
            className="nisbet-mono search-end-line"
            style={{ padding: '40px 0 0', fontSize: 10.5 }}
          >
            <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
            <span>{t('channel.endOfVideos')}</span>
            <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
          </div>
        )}
      </>
    )
  ) : null;

  return (
    <div className="relative flex min-h-svh flex-col overflow-x-clip">
      <GirihPattern />
      <SiteHeader back>
        <SearchBar
          onSubmit={runSearch}
          compact
          className="max-w-[520px]"
          placeholder={t('common.search')}
        />
      </SiteHeader>

      <main
        style={{
          position: 'relative',
          width: 'min(1024px, 100% - 32px)',
          marginInline: 'auto',
          flex: 1,
          padding: '24px 0 48px',
        }}
      >
        {channelQuery.isError ? (
          <Notice
            eyebrow={t('channel.unavailableEyebrow')}
            title={t('channel.unavailableTitle')}
            message={translateError(t, channelQuery.error)}
            action={
              <button
                type="button"
                className="nisbet-btn nisbet-btn--primary"
                onClick={() => channelQuery.refetch()}
              >
                {t('common.tryAgain')}
              </button>
            }
          />
        ) : channelQuery.isPending ? (
          <div role="status" aria-busy="true" aria-label={t('channel.loading')}>
            <div className="nisbet-frame nisbet-frame-md" aria-hidden="true">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 16,
                  padding: '20px',
                }}
              >
                <span
                  className="nisbet-skeleton"
                  style={{ width: 80, height: 80, flexShrink: 0, clipPath: OCTAGON }}
                />
                <div style={{ flex: 1, display: 'grid', gap: 10 }}>
                  <span className="nisbet-skeleton" style={{ height: 10, width: 86 }} />
                  <span className="nisbet-skeleton" style={{ height: 22, width: '52%' }} />
                  <span className="nisbet-skeleton" style={{ height: 11, width: '38%' }} />
                </div>
              </div>
            </div>
            <div className="search-grid" style={{ marginTop: 24 }}>
              {SKELETON_KEYS.map((key) => (
                <VideoRowSkeleton key={key} />
              ))}
            </div>
          </div>
        ) : channel ? (
          <>
            <Panel innerClassName="p-0">
              <div style={{ position: 'relative', overflow: 'hidden' }}>
                {channel.banner ? (
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      backgroundImage: `url(${channel.banner})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      opacity: 0.14,
                      filter: 'blur(18px)',
                      transform: 'scale(1.2)',
                    }}
                  />
                ) : null}

                <div
                  style={{
                    position: 'relative',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 16,
                    padding: '20px 20px 0',
                  }}
                >
                  <Octagon
                    size={84}
                    fill="var(--nb-bg-recessed)"
                    stroke="var(--nb-hairline)"
                    style={{
                      width: 'clamp(68px, 11vw, 88px)',
                      height: 'clamp(68px, 11vw, 88px)',
                      flexShrink: 0,
                    }}
                  >
                    {channel.avatar ? (
                      <img
                        src={channel.avatar}
                        alt=""
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <StarMark size={22} className="gold-text" />
                    )}
                  </Octagon>

                  <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                    <p className="nisbet-overline" style={{ margin: 0 }}>
                      {t('channel.eyebrow')}
                    </p>
                    <h1
                      style={{
                        margin: '6px 0 0',
                        fontFamily: DISPLAY_FONT,
                        fontSize: 'clamp(24px, 4.5vw, 34px)',
                        fontWeight: 700,
                        letterSpacing: '-0.02em',
                        lineHeight: 1.12,
                        color: 'var(--nb-text-primary)',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {channel.name}
                    </h1>
                    <p
                      className="nisbet-mono nisbet-nums"
                      style={{
                        margin: '8px 0 0',
                        fontSize: 11.5,
                        lineHeight: 1.6,
                        color: 'var(--nb-text-secondary)',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {[channel.handle, channel.subscribersText, channel.videosText]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <div
                      style={{
                        marginTop: 12,
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      {kids.active ? null : blockOpen ? (
                        <form
                          onSubmit={(event) => void confirmChannelBlock(event)}
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <span className="nisbet-input" style={{ width: 190, maxWidth: '100%' }}>
                            <Lock
                              size={13}
                              strokeWidth={1.8}
                              aria-hidden="true"
                              style={{ flexShrink: 0, color: 'var(--nb-text-secondary)' }}
                            />
                            <input
                              type="password"
                              autoComplete="current-password"
                              value={blockPassword}
                              onChange={(event) => setBlockPassword(event.target.value)}
                              placeholder={t('parent.password')}
                              aria-label={t('parent.password')}
                            />
                          </span>
                          <button
                            type="submit"
                            disabled={blockBusy}
                            className="nisbet-btn nisbet-btn--warm"
                          >
                            {blockBusy ? (
                              <Loader2
                                size={13}
                                strokeWidth={2}
                                className="page-spin"
                                aria-hidden="true"
                              />
                            ) : null}
                            {t('channel.blockSubmit')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBlockOpen(false);
                              setBlockPassword('');
                              setBlockError(null);
                            }}
                            className="nisbet-btn nisbet-btn--ghost"
                          >
                            {t('channel.blockCancel')}
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={startChannelBlock}
                          className="nisbet-btn nisbet-btn--secondary"
                        >
                          <span>
                            <Lock size={12} strokeWidth={1.8} aria-hidden="true" />
                            {t('channel.blockChannel')}
                          </span>
                        </button>
                      )}
                      {!kids.active && blockError ? (
                        <p
                          role="alert"
                          className="warm-text"
                          style={{ margin: 0, fontSize: 11.5, lineHeight: 1.6 }}
                        >
                          {blockError}
                          {!hasPassword(blocking) ? (
                            <>
                              {' '}
                              <Link to="/settings" className="page-link">
                                {t('channel.openSettings')}
                              </Link>
                            </>
                          ) : null}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>

                {channel.description ? (
                  <p
                    className="page-lead"
                    style={{ position: 'relative', margin: 0, padding: '14px 20px 20px' }}
                  >
                    {channel.description}
                  </p>
                ) : (
                  <div style={{ height: 20 }} />
                )}
              </div>
            </Panel>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                marginTop: 28,
                marginBottom: 12,
              }}
            >
              {showTabs ? (
                <div
                  className="nisbet-tabs page-tabs"
                  role="tablist"
                  aria-label={t('channel.eyebrow')}
                >
                  {tabs.map((item, index) => (
                    <button
                      key={item.value}
                      ref={(node) => {
                        tabRefs.current[item.value] = node;
                      }}
                      id={`channel-tab-${item.value}`}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === item.value}
                      aria-controls="channel-panel"
                      tabIndex={activeTab === item.value ? 0 : -1}
                      onClick={() => setTab(item.value)}
                      onKeyDown={(event) => onTabKeyDown(event, index)}
                      className={cn('nisbet-tab', activeTab === item.value && 'nisbet-tab--active')}
                    >
                      {item.label}
                      <span
                        className="nisbet-nums"
                        style={{ fontSize: 10.5, marginInlineStart: 6 }}
                      >
                        {item.count}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="nisbet-overline" style={{ margin: 0 }}>
                  {t('channel.videos')}
                </p>
              )}
            </div>

            <StarDivider starSize={5} />

            {showTabs ? (
              <div id="channel-panel" role="tabpanel" aria-labelledby={`channel-tab-${activeTab}`}>
                {content}
              </div>
            ) : (
              content
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
