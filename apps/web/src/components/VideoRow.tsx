import type { SearchResult } from '@murakebe/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { MurakebeOctagonMark, Octagon } from '@/components/nisbet';

/**
 * Media card, NISBET mobile anatomy: chamfered container, 16:9 thumb, 48px
 * octagon play button, mono overline meta, 15px title. Progress appears when
 * a local watch position exists.
 */
export function VideoRow({ result }: { result: SearchResult }) {
  const { t } = useTranslation();
  const [thumbFailed, setThumbFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const metaRight = [result.viewsText, result.publishedText].filter(Boolean).join(' · ');

  return (
    <Link
      to={`/watch/${result.id}`}
      className="nisbet-media"
      style={{ display: 'block', textDecoration: 'none' }}
    >
      <div className="nisbet-media-thumb">
        {!thumbFailed && result.thumbnail ? (
          <img
            src={result.thumbnail}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setThumbFailed(true)}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        ) : null}
        <span className="nisbet-media-play" aria-hidden="true">
          {thumbFailed || !result.thumbnail ? (
            <MurakebeOctagonMark size={24} />
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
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
        ) : result.durationText ? (
          <span
            className="nisbet-badge nisbet-on-media nisbet-nums"
            style={{ position: 'absolute', insetInlineEnd: 10, bottom: 10 }}
          >
            {result.durationText}
          </span>
        ) : null}
      </div>

      <div className="nisbet-media-body">
        <div className="nisbet-media-meta">
          {result.channel.avatar && !avatarFailed ? (
            <Octagon size={20} small fill="var(--nb-bg-recessed)" stroke="var(--nb-hairline-slate)">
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
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {result.channel.name}
          </span>
          {metaRight ? (
            <span className="nisbet-nums" style={{ marginInlineStart: 'auto', flexShrink: 0 }}>
              {metaRight}
            </span>
          ) : null}
        </div>
        <h3 className="nisbet-media-title">{result.title}</h3>
      </div>
    </Link>
  );
}

export function VideoRowSkeleton() {
  return (
    <div className="nisbet-media" aria-hidden="true">
      <div className="nisbet-media-thumb" />
      <div className="nisbet-media-body">
        <div
          className="nisbet-media-meta"
          style={{ height: 10, width: '45%', background: 'var(--nb-bg-recessed)' }}
        />
        <div
          style={{
            height: 15,
            width: '80%',
            marginTop: 8,
            background: 'var(--nb-bg-recessed)',
          }}
        />
      </div>
    </div>
  );
}
