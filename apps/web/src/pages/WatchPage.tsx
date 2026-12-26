import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Info, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { AdPlayer } from '@/components/AdPlayer';
import { DownloadButton } from '@/components/DownloadButton';
import { GirihPattern } from '@/components/GirihPattern';
import { Notice } from '@/components/Notice';
import { Chamfer, MurakebeLogo, Octagon } from '@/components/nisbet';
import { PlaybackChoice } from '@/components/PlaybackChoice';
import { Player } from '@/components/Player';
import { SearchBar } from '@/components/SearchBar';
import { ShareButton } from '@/components/ShareButton';
import { SiteHeader } from '@/components/SiteHeader';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { ApiError, api, shouldRetry } from '@/lib/api';
import { translateError } from '@/lib/errors';
import { recordWatch } from '@/lib/history';
import { searchTarget } from '@/lib/links';
import { isNative, onNativePipChange } from '@/lib/native';

type PlaybackMode = 'ask' | 'clean' | 'ads';

export function WatchPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [mode, setMode] = useState<PlaybackMode>('ask');
  const [adFallback, setAdFallback] = useState(false);
  const [audio, setAudio] = useState<string | null>(null);
  const [inPip, setInPip] = useState(false);

  // The same page component handles every video; a new id gets a new question.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on navigation
  useEffect(() => {
    setMode('ask');
    setAdFallback(false);
    setDescriptionOpen(false);
    setAudio(null);
  }, [id]);

  const videoQuery = useQuery({
    queryKey: ['video', id],
    queryFn: () => api.video(id),
    enabled: id.length > 0,
    staleTime: 10 * 60 * 1000,
    retry: shouldRetry,
  });

  const streamQuery = useQuery({
    queryKey: ['stream', id, audio],
    queryFn: () => api.stream(id, audio),
    // Clean playback is the only mode that needs extracted streams. Asking
    // first also avoids a second, expensive lookup for a missing video.
    enabled: videoQuery.isSuccess && mode === 'clean',
    staleTime: 30 * 60 * 1000,
    retry: shouldRetry,
  });

  const video = videoQuery.data;
  useDocumentTitle(video ? `${video.title} — murakebe` : 'murakebe');

  // In PiP only the video may remain: no top bar, title, description or tabs.
  useEffect(() => {
    if (!isNative()) return;
    let mounted = true;
    let handle: { remove: () => Promise<void> } | undefined;
    void onNativePipChange(({ inPip: value }) => setInPip(value)).then((listener) => {
      if (mounted) handle = listener;
      else void listener.remove();
    });
    return () => {
      mounted = false;
      void handle?.remove();
    };
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset scroll on a new video
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  // Opening a video is enough to put it in history; the player keeps the
  // position up to date from there.
  useEffect(() => {
    if (!video) return;
    recordWatch({
      id: video.id,
      title: video.title,
      channelId: video.channel.id,
      channelName: video.channel.name,
      thumbnail: video.thumbnail,
      durationSeconds: video.durationSeconds,
    });
  }, [video]);

  const runSearch = (query: string) => {
    navigate(searchTarget(query));
  };

  const filtered = videoQuery.error instanceof ApiError && videoQuery.error.code === 'filtered';
  const notFound =
    videoQuery.error instanceof ApiError &&
    (videoQuery.error.status === 404 || videoQuery.error.status === 400);
  const streamFiltered =
    streamQuery.error instanceof ApiError && streamQuery.error.code === 'filtered';

  const theater =
    mode === 'ask' ? (
      video ? (
        <PlaybackChoice
          thumbnail={video.thumbnail}
          title={video.title}
          onClean={() => setMode('clean')}
          onAds={() => setMode('ads')}
        />
      ) : videoQuery.isError ? (
        <div
          style={{
            position: 'relative',
            display: 'flex',
            aspectRatio: '16 / 9',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            padding: '0 24px',
            textAlign: 'center',
            background: '#090E17',
          }}
        >
          <MurakebeLogo size={48} />
          <p
            style={{ margin: 0, maxWidth: '36ch', fontSize: 13, lineHeight: 1.6, color: '#A6B4C9' }}
          >
            {translateError(t, videoQuery.error)}
          </p>
          <p
            style={{
              margin: 0,
              maxWidth: '34ch',
              fontSize: 11.5,
              lineHeight: 1.6,
              color: '#8B9BB4',
            }}
          >
            {t('watch.adsFallbackHint')}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={() => void videoQuery.refetch()}
              className="nisbet-btn nisbet-btn--secondary"
            >
              <span>{t('common.tryAgain')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAdFallback(false);
                setMode('ads');
              }}
              className="nisbet-btn nisbet-btn--primary"
            >
              {t('watch.switchToAds')}
            </button>
          </div>
        </div>
      ) : (
        <TheaterLoading label={t('watch.preparing')} />
      )
    ) : mode === 'ads' ? (
      <AdPlayer
        key={`ads-${id}`}
        videoId={id}
        durationSeconds={video?.durationSeconds ?? null}
        onFallback={() => {
          if (video) {
            setAdFallback(true);
            setMode('clean');
          } else {
            setAdFallback(false);
            setMode('ask');
          }
        }}
      />
    ) : video && streamQuery.data ? (
      <Player key={video.id} video={video} stream={streamQuery.data} onAudioSelect={setAudio} />
    ) : streamQuery.isError ? (
      <div
        style={{
          position: 'relative',
          display: 'flex',
          aspectRatio: '16 / 9',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          padding: '0 24px',
          textAlign: 'center',
          background: '#090E17',
        }}
      >
        <MurakebeLogo size={48} />
        <p style={{ margin: 0, maxWidth: '36ch', fontSize: 13, lineHeight: 1.6, color: '#A6B4C9' }}>
          {translateError(t, streamQuery.error)}
        </p>
        {streamFiltered ? (
          <button
            type="button"
            onClick={() => navigate('/')}
            className="nisbet-btn nisbet-btn--secondary"
          >
            <span>{t('common.backToNiche')}</span>
          </button>
        ) : (
          <>
            <p
              style={{
                margin: 0,
                maxWidth: '34ch',
                fontSize: 11.5,
                lineHeight: 1.6,
                color: '#8B9BB4',
              }}
            >
              {t('watch.adsFallbackHint')}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
              <button
                type="button"
                onClick={() => void streamQuery.refetch()}
                className="nisbet-btn nisbet-btn--secondary"
              >
                <span>{t('common.tryAgain')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdFallback(false);
                  setMode('ads');
                }}
                className="nisbet-btn nisbet-btn--primary"
              >
                {t('watch.switchToAds')}
              </button>
            </div>
          </>
        )}
      </div>
    ) : (
      <TheaterLoading label={t('watch.preparing')} thumbnail={video?.thumbnail ?? null} />
    );

  return (
    <div className="relative flex min-h-svh flex-col overflow-x-clip">
      {inPip ? null : <GirihPattern />}
      {inPip ? null : (
        <SiteHeader back>
          <SearchBar
            onSubmit={runSearch}
            compact
            className="max-w-[520px]"
            placeholder={t('watch.placeholder')}
          />
        </SiteHeader>
      )}

      <main
        style={
          inPip
            ? {
                position: 'relative',
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }
            : {
                position: 'relative',
                width: 'min(1120px, 100% - 32px)',
                marginInline: 'auto',
                flex: 1,
                padding: '24px 0 48px',
              }
        }
      >
        {filtered ? (
          <Notice
            eyebrow={t('watch.unavailableEyebrow')}
            title={t('errors.filtered')}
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
        ) : notFound && mode !== 'ads' ? (
          <Notice
            eyebrow={t('watch.unavailableEyebrow')}
            title={t('watch.goneTitle')}
            message={t('watch.goneMessage')}
            action={
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
                <button
                  type="button"
                  className="nisbet-btn nisbet-btn--secondary"
                  onClick={() => {
                    setAdFallback(false);
                    setMode('ads');
                  }}
                >
                  {t('watch.switchToAds')}
                </button>
                <button
                  type="button"
                  className="nisbet-btn nisbet-btn--primary"
                  onClick={() => navigate('/')}
                >
                  {t('common.backToNiche')}
                </button>
              </div>
            }
          />
        ) : (
          <>
            {adFallback && mode === 'clean' ? (
              <div className="nisbet-frame nisbet-frame-single" style={{ marginBottom: 12 }}>
                <div
                  className="nisbet-frame-inner"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: '10px 12px',
                  }}
                >
                  <Info
                    size={14}
                    strokeWidth={1.8}
                    aria-hidden="true"
                    style={{ marginTop: 2, flexShrink: 0, color: 'var(--nb-turkuaz)' }}
                  />
                  <p
                    style={{
                      margin: 0,
                      flex: 1,
                      fontSize: 12,
                      lineHeight: 1.55,
                      color: 'var(--nb-text-secondary)',
                    }}
                  >
                    {t('watch.adFallback')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setAdFallback(false)}
                    aria-label={t('watch.dismiss')}
                    title={t('watch.dismiss')}
                    className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost"
                    style={{ width: 28, height: 28, minWidth: 28 }}
                  >
                    <X size={12} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : null}

            {inPip ? (
              theater
            ) : (
              <Chamfer c={14} line="var(--nb-hairline)" surface="#090E17">
                {theater}
              </Chamfer>
            )}

            {mode !== 'ask' && video ? (
              <div className="watch-mode">
                <p className="watch-mode__label">{t('watch.modeLabel')}</p>
                <fieldset className="watch-mode__switch" aria-label={t('watch.modeLabel')}>
                  <button
                    type="button"
                    aria-pressed={mode === 'clean'}
                    className="watch-mode__option"
                    onClick={() => {
                      if (mode === 'clean') return;
                      setAdFallback(false);
                      setMode('clean');
                    }}
                  >
                    {t('watch.cleanMode')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={mode === 'ads'}
                    className="watch-mode__option"
                    onClick={() => {
                      if (mode === 'ads') return;
                      setAdFallback(false);
                      setMode('ads');
                    }}
                  >
                    {t('watch.adMode')}
                  </button>
                </fieldset>
              </div>
            ) : null}

            {inPip ? null : (
              <section style={{ marginTop: 28 }}>
                {video ? (
                  <>
                    <p className="nisbet-overline" style={{ margin: 0 }}>
                      {t('watch.eyebrow')}
                    </p>
                    <h1
                      style={{
                        margin: '10px 0 0',
                        maxWidth: '44ch',
                        fontFamily: "'Plus Jakarta Sans Variable', var(--nb-font-sans)",
                        fontSize: 'clamp(24px, 4vw, 34px)',
                        fontWeight: 600,
                        letterSpacing: '-0.02em',
                        lineHeight: 1.25,
                        color: 'var(--nb-text-primary)',
                      }}
                    >
                      {video.title}
                    </h1>

                    <div
                      style={{
                        marginTop: 20,
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 12,
                      }}
                    >
                      {(() => {
                        const channelBody = (
                          <>
                            <Octagon
                              size={40}
                              fill="var(--nb-bg-recessed)"
                              stroke="var(--nb-hairline)"
                            >
                              {video.channel.avatar ? (
                                <img
                                  src={video.channel.avatar}
                                  alt=""
                                  loading="lazy"
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              ) : (
                                <MurakebeLogo size={20} />
                              )}
                            </Octagon>
                            <span style={{ minWidth: 0, textAlign: 'start' }}>
                              <span
                                style={{
                                  display: 'block',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  fontSize: 14,
                                  fontWeight: 600,
                                  color: 'var(--nb-text-primary)',
                                }}
                              >
                                {video.channel.name}
                              </span>
                              <span
                                className="nisbet-nums"
                                style={{
                                  display: 'block',
                                  marginTop: 2,
                                  fontSize: 11.5,
                                  color: 'var(--nb-text-secondary)',
                                }}
                              >
                                {[video.viewsText, video.publishedText].filter(Boolean).join(' · ')}
                              </span>
                            </span>
                          </>
                        );

                        return video.channel.id ? (
                          <Link
                            to={`/channel/${encodeURIComponent(video.channel.id)}`}
                            style={{
                              display: 'flex',
                              minWidth: 0,
                              minHeight: 44,
                              alignItems: 'center',
                              gap: 12,
                              textDecoration: 'none',
                            }}
                          >
                            {channelBody}
                          </Link>
                        ) : (
                          <div
                            style={{
                              display: 'flex',
                              minWidth: 0,
                              minHeight: 44,
                              alignItems: 'center',
                              gap: 12,
                            }}
                          >
                            {channelBody}
                          </div>
                        );
                      })()}

                      <div
                        style={{
                          marginInlineStart: 'auto',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <ShareButton id={video.id} title={video.title} />
                        {mode === 'clean' ? (
                          <DownloadButton
                            id={video.id}
                            audio={audio}
                            qualities={
                              streamQuery.data?.mode === 'dash'
                                ? (streamQuery.data.qualities ?? [])
                                : []
                            }
                          />
                        ) : null}
                      </div>
                    </div>

                    {video.description ? (
                      <div
                        style={{
                          marginTop: 24,
                          borderTop: '1px solid var(--nb-divider)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setDescriptionOpen((value) => !value)}
                          aria-expanded={descriptionOpen}
                          style={{
                            display: 'flex',
                            width: '100%',
                            minHeight: 44,
                            alignItems: 'center',
                            gap: 8,
                            padding: '14px 0',
                            background: 'transparent',
                            border: 0,
                            cursor: 'pointer',
                            textAlign: 'start',
                          }}
                        >
                          <span
                            className="nisbet-status-dot nisbet-status-dot--gold"
                            aria-hidden="true"
                          />
                          <span className="nisbet-overline">{t('watch.description')}</span>
                          <ChevronDown
                            size={15}
                            strokeWidth={1.6}
                            aria-hidden="true"
                            style={{
                              marginInlineStart: 'auto',
                              color: 'var(--nb-text-secondary)',
                              transition:
                                'transform var(--nb-dur-base, 220ms) var(--nb-ease-kamish, cubic-bezier(0.22,1,0.36,1))',
                              transform: descriptionOpen ? 'rotate(180deg)' : undefined,
                            }}
                          />
                        </button>

                        {descriptionOpen ? (
                          <div
                            style={{
                              maxWidth: '68ch',
                              paddingBottom: 28,
                              whiteSpace: 'pre-wrap',
                              fontSize: 13.5,
                              lineHeight: 1.65,
                              color: 'var(--nb-text-secondary)',
                            }}
                          >
                            {video.description}
                          </div>
                        ) : (
                          <p
                            style={{
                              margin: '0 0 16px',
                              maxWidth: '68ch',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                              fontSize: 13,
                              lineHeight: 1.6,
                              color: 'var(--nb-text-secondary)',
                            }}
                          >
                            {video.description}
                          </p>
                        )}
                      </div>
                    ) : null}
                  </>
                ) : videoQuery.isError ? (
                  <Notice
                    eyebrow={t('watch.unavailableEyebrow')}
                    title={t('watch.loadErrorTitle')}
                    message={translateError(t, videoQuery.error)}
                    action={
                      <button
                        type="button"
                        className="nisbet-btn nisbet-btn--primary"
                        onClick={() => videoQuery.refetch()}
                      >
                        {t('common.tryAgain')}
                      </button>
                    }
                  />
                ) : (
                  <div
                    role="status"
                    aria-busy="true"
                    aria-label={t('watch.loadingDetails')}
                    style={{ marginTop: 28 }}
                  >
                    <div
                      style={{ height: 24, width: '75%', background: 'var(--nb-bg-recessed)' }}
                    />
                    <div
                      style={{
                        height: 16,
                        width: 160,
                        marginTop: 12,
                        background: 'var(--nb-bg-recessed)',
                      }}
                    />
                  </div>
                )}
              </section>
            )}

            {inPip ? null : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 12,
                  paddingTop: 80,
                  paddingBottom: 40,
                }}
              >
                <div style={{ height: 1, width: 160, background: 'var(--nb-divider)' }} />
                <p
                  className="nisbet-mono"
                  style={{
                    margin: 0,
                    fontSize: 9,
                    letterSpacing: '0.28em',
                    textTransform: 'uppercase',
                    color: 'var(--nb-text-secondary)',
                  }}
                >
                  {t('watch.endOfPage')}
                </p>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function TheaterLoading({ label, thumbnail }: { label: string; thumbnail?: string | null }) {
  return (
    <div
      role="status"
      aria-label={label}
      style={{
        position: 'relative',
        display: 'flex',
        aspectRatio: '16 / 9',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        overflow: 'hidden',
        background: '#090E17',
      }}
    >
      {thumbnail ? (
        <img
          src={thumbnail}
          alt=""
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: 0.4,
          }}
        />
      ) : null}
      <div
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, background: 'rgba(9,14,23,0.55)' }}
      />
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <MurakebeLogo size={52} />
        <p className="nisbet-overline" style={{ margin: 0, color: '#8B9BB4' }}>
          {label}
        </p>
        <span className="nisbet-loader-bar" aria-hidden="true" />
      </div>
    </div>
  );
}
