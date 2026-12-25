import type { SearchResult } from '@murakebe/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { MurakebeOctagonMark, Octagon } from '@/components/nisbet';
import { metaLine, usableText } from '@/lib/display';

interface VideoRowProps {
  result: SearchResult;
  /** Stagger in ms for the first screenful; 0 means no delay. */
  enterDelay?: number;
}

/**
 * Video result card (NISBET): layered chamfer frame (outer line changes on
 * hover/focus), 16:9 thumb, octagon play mark, channel on its own line,
 * two-line title clamp and a quiet views · date line.
 */
export function VideoRow({ result, enterDelay = 0 }: VideoRowProps) {
  const { t } = useTranslation();
  const [thumbFailed, setThumbFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const channelName = usableText(result.channel.name);
  const metaRight = metaLine([result.viewsText, result.publishedText]);
  const duration = usableText(result.durationText);

  return (
    <Link
      to={`/watch/${result.id}`}
      className="nisbet-media search-result-card search-result-enter"
      style={enterDelay ? { animationDelay: `${enterDelay}ms` } : undefined}
    >
      <div className="search-result-card-inner">
        <div className="nisbet-media-thumb">
          {!thumbFailed && result.thumbnail ? (
            <img
              src={result.thumbnail}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setThumbFailed(true)}
              className="search-card-thumb-img"
            />
          ) : null}
          <span className="nisbet-media-play" aria-hidden="true">
            {thumbFailed || !result.thumbnail ? (
              <MurakebeOctagonMark size={24} />
            ) : (
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </span>
          {result.live ? (
            <span
              className="nisbet-badge nisbet-on-media nisbet-nums"
              style={{ position: 'absolute', insetInlineEnd: 10, bottom: 10 }}
            >
              {t('search.live')}
            </span>
          ) : duration ? (
            <span
              className="nisbet-badge nisbet-on-media nisbet-nums"
              style={{ position: 'absolute', insetInlineEnd: 10, bottom: 10 }}
            >
              {duration}
            </span>
          ) : null}
        </div>

        <div className="nisbet-media-body search-card-body">
          <div className="search-card-channel">
            {result.channel.avatar && !avatarFailed ? (
              <Octagon
                size={20}
                small
                fill="var(--nb-bg-recessed)"
                stroke="var(--nb-hairline-slate)"
              >
                <img
                  src={result.channel.avatar}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  onError={() => setAvatarFailed(true)}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </Octagon>
            ) : (
              <span className="nisbet-status-dot nisbet-status-dot--gold" aria-hidden="true" />
            )}
            {channelName ? <span className="search-card-channel-name">{channelName}</span> : null}
          </div>
          <h3 className="nisbet-media-title search-card-title">{result.title}</h3>
          <p className="search-card-meta nisbet-nums">{metaRight}</p>
        </div>
      </div>
    </Link>
  );
}

export function VideoRowSkeleton() {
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
