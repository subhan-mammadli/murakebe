import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { GirihPattern } from '@/components/GirihPattern';
import { Notice } from '@/components/Notice';
import { Chamfer, chamferPolygon } from '@/components/nisbet';
import { StarDivider } from '@/components/Ornament';
import { DISPLAY_FONT, Panel } from '@/components/PageShell';
import { SearchBar } from '@/components/SearchBar';
import { SiteHeader } from '@/components/SiteHeader';
import { StarMark } from '@/components/StarMark';
import { VideoRow, VideoRowSkeleton } from '@/components/VideoRow';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { ApiError, api, shouldRetry } from '@/lib/api';
import { translateError } from '@/lib/errors';
import { searchTarget } from '@/lib/links';

const SKELETON_KEYS = ['one', 'two', 'three', 'four', 'five'];

export function PlaylistPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();

  const playlistQuery = useQuery({
    queryKey: ['playlist', id],
    queryFn: () => api.playlist(id),
    enabled: id.length > 0,
    staleTime: 10 * 60 * 1000,
    retry: shouldRetry,
  });

  const playlist = playlistQuery.data;
  useDocumentTitle(playlist ? `${playlist.title} — murakebe` : 'murakebe');

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset scroll on a new playlist
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  const runSearch = (query: string) => {
    navigate(searchTarget(query));
  };

  const notFound =
    playlistQuery.error instanceof ApiError &&
    (playlistQuery.error.status === 404 || playlistQuery.error.status === 400);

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
          padding: 'clamp(24px, 4vw, 40px) 0 48px',
        }}
      >
        {notFound ? (
          <Notice
            eyebrow={t('watch.unavailableEyebrow')}
            title={t('playlist.unavailableTitle')}
            message={t('watch.goneMessage')}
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
        ) : playlistQuery.isError ? (
          <Notice
            eyebrow={t('watch.unavailableEyebrow')}
            title={t('playlist.unavailableTitle')}
            message={translateError(t, playlistQuery.error)}
            action={
              <button
                type="button"
                className="nisbet-btn nisbet-btn--primary"
                onClick={() => playlistQuery.refetch()}
              >
                {t('common.tryAgain')}
              </button>
            }
          />
        ) : playlistQuery.isPending ? (
          <div role="status" aria-busy="true" aria-label={t('playlist.loading')}>
            <div className="nisbet-frame nisbet-frame-md" aria-hidden="true">
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 20,
                  padding: 20,
                }}
              >
                <span
                  className="nisbet-skeleton"
                  style={{
                    width: 'min(260px, 100%)',
                    aspectRatio: '16 / 9',
                    flex: '0 1 260px',
                    clipPath: chamferPolygon(6),
                  }}
                />
                <div style={{ flex: '1 1 220px', display: 'grid', gap: 10 }}>
                  <span className="nisbet-skeleton" style={{ height: 10, width: 84 }} />
                  <span className="nisbet-skeleton" style={{ height: 24, width: '58%' }} />
                  <span className="nisbet-skeleton" style={{ height: 11, width: '36%' }} />
                </div>
              </div>
            </div>
            <div className="search-grid" style={{ marginTop: 24 }}>
              {SKELETON_KEYS.map((key) => (
                <VideoRowSkeleton key={key} />
              ))}
            </div>
          </div>
        ) : playlist ? (
          <>
            <Panel innerClassName="p-0">
              <div style={{ position: 'relative', overflow: 'hidden' }}>
                {playlist.thumbnail ? (
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      backgroundImage: `url(${playlist.thumbnail})`,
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
                    gap: 20,
                    padding: '20px 20px 0',
                  }}
                >
                  <Chamfer
                    c={10}
                    line="var(--nb-hairline)"
                    surface="var(--nb-bg-recessed)"
                    innerClassName="p-0"
                    style={{ width: 'min(260px, 100%)', flex: '0 1 260px' }}
                  >
                    <div
                      style={{
                        position: 'relative',
                        display: 'grid',
                        placeItems: 'center',
                        aspectRatio: '16 / 9',
                        overflow: 'hidden',
                        background: 'var(--nb-bg-recessed)',
                      }}
                    >
                      {playlist.thumbnail ? (
                        <img
                          src={playlist.thumbnail}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          style={{
                            display: 'block',
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                          }}
                        />
                      ) : (
                        <StarMark size={22} className="gold-text" aria-hidden="true" />
                      )}
                      {playlist.videoCountText ? (
                        <span
                          className="nisbet-badge nisbet-on-media nisbet-nums"
                          style={{ position: 'absolute', insetInlineEnd: 8, bottom: 8 }}
                        >
                          {playlist.videoCountText}
                        </span>
                      ) : null}
                    </div>
                  </Chamfer>

                  <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                    <p className="nisbet-overline" style={{ margin: 0 }}>
                      {t('playlist.eyebrow')}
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
                      {playlist.title}
                    </h1>

                    {playlist.channel.id ? (
                      <p style={{ margin: '10px 0 0' }}>
                        <Link
                          to={`/channel/${encodeURIComponent(playlist.channel.id)}`}
                          className="page-link"
                          style={{ fontSize: 12.5, fontWeight: 500, overflowWrap: 'anywhere' }}
                        >
                          {playlist.channel.name}
                        </Link>
                      </p>
                    ) : (
                      <p
                        style={{
                          margin: '10px 0 0',
                          fontSize: 12.5,
                          fontWeight: 500,
                          color: 'var(--nb-text-primary)',
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {playlist.channel.name}
                      </p>
                    )}

                    {playlist.viewsText || playlist.updatedText ? (
                      <p
                        className="nisbet-mono nisbet-nums"
                        style={{
                          margin: '8px 0 0',
                          fontSize: 11,
                          letterSpacing: '0.02em',
                          lineHeight: 1.6,
                          color: 'var(--nb-text-secondary)',
                        }}
                      >
                        {[playlist.viewsText, playlist.updatedText].filter(Boolean).join(' · ')}
                      </p>
                    ) : null}
                  </div>
                </div>

                {playlist.description && playlist.description !== playlist.title ? (
                  <p
                    className="page-lead"
                    style={{ position: 'relative', margin: 0, padding: '14px 20px 20px' }}
                  >
                    {playlist.description}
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
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: 8,
                marginTop: 28,
                marginBottom: 12,
              }}
            >
              <h2 className="nisbet-overline" style={{ margin: 0 }}>
                {t('channel.videos')}
              </h2>
              <p
                className="nisbet-mono nisbet-nums"
                style={{ margin: 0, fontSize: 11, color: 'var(--nb-text-secondary)' }}
              >
                {t('playlist.videoCount', { count: playlist.videos.length })}
              </p>
            </div>

            <StarDivider starSize={6} />

            {playlist.videos.length === 0 ? (
              <Notice
                eyebrow={t('playlist.eyebrow')}
                title={t('playlist.emptyTitle')}
                message={t('playlist.emptyMessage')}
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
                  {playlist.videos.map((video) => (
                    <VideoRow key={video.id} result={video} />
                  ))}
                </div>
                <div
                  className="nisbet-mono search-end-line"
                  style={{ padding: '40px 0 0', fontSize: 10.5 }}
                >
                  <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
                  <span>{t('playlist.endOfVideos')}</span>
                  <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
                </div>
              </>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
