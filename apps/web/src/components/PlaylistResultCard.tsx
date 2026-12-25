import type { PlaylistSummary } from '@murakebe/shared';
import { ListVideo } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { MurakebeOctagonMark } from '@/components/nisbet';
import { metaLine, usableText } from '@/lib/display';

interface PlaylistResultCardProps {
  playlist: PlaylistSummary;
  enterDelay?: number;
}

/** Playlist search result: same layered card frame as video results. */
export function PlaylistResultCard({ playlist, enterDelay = 0 }: PlaylistResultCardProps) {
  const { t } = useTranslation();
  const [thumbFailed, setThumbFailed] = useState(false);

  const channelName = usableText(playlist.channel.name);
  const count = usableText(playlist.videoCountText);
  const meta = metaLine([playlist.viewsText, playlist.updatedText]);

  return (
    <Link
      to={`/playlist/${encodeURIComponent(playlist.id)}`}
      className="nisbet-media search-result-card search-result-enter"
      style={enterDelay ? { animationDelay: `${enterDelay}ms` } : undefined}
      aria-label={`${playlist.title} — ${t('search.openPlaylist')}`}
    >
      <div className="search-result-card-inner">
        <div className="nisbet-media-thumb">
          {!thumbFailed && playlist.thumbnail ? (
            <img
              src={playlist.thumbnail}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setThumbFailed(true)}
              className="search-card-thumb-img"
            />
          ) : null}
          <span className="nisbet-media-play" aria-hidden="true">
            {thumbFailed || !playlist.thumbnail ? (
              <MurakebeOctagonMark size={24} />
            ) : (
              <ListVideo size={17} strokeWidth={1.8} aria-hidden="true" />
            )}
          </span>
          {count ? (
            <span
              className="nisbet-badge nisbet-on-media nisbet-nums"
              style={{ position: 'absolute', insetInlineEnd: 10, bottom: 10 }}
            >
              {count}
            </span>
          ) : null}
        </div>

        <div className="nisbet-media-body search-card-body">
          <div className="search-card-channel">
            <span className="nisbet-status-dot nisbet-status-dot--gold" aria-hidden="true" />
            {channelName ? <span className="search-card-channel-name">{channelName}</span> : null}
          </div>
          <h3 className="nisbet-media-title search-card-title">{playlist.title}</h3>
          <p className="search-card-meta nisbet-nums">{meta}</p>
        </div>
      </div>
    </Link>
  );
}

export function PlaylistResultSkeleton() {
  return (
    <div className="nisbet-media search-result-card search-skeleton" aria-hidden="true">
      <div className="search-result-card-inner">
        <div className="nisbet-media-thumb search-skeleton-thumb" />
        <div className="nisbet-media-body search-card-body">
          <div className="search-skeleton-channel">
            <span className="nisbet-skeleton search-skeleton-dot" />
            <span className="nisbet-skeleton" style={{ height: 11, width: '44%' }} />
          </div>
          <div className="nisbet-skeleton" style={{ height: 15, width: '92%', marginTop: 10 }} />
          <div className="nisbet-skeleton" style={{ height: 15, width: '64%', marginTop: 6 }} />
          <div className="nisbet-skeleton" style={{ height: 11, width: '38%', marginTop: 13 }} />
        </div>
      </div>
    </div>
  );
}
