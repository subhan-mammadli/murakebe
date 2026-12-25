import type { ChannelSummary } from '@murakebe/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { MurakebeOctagonMark, Octagon } from '@/components/nisbet';

export function ChannelRow({ channel }: { channel: ChannelSummary }) {
  const { t } = useTranslation();
  const [avatarFailed, setAvatarFailed] = useState(false);

  const meta = [channel.handle, channel.subscribersText, channel.videosText]
    .filter(Boolean)
    .join(' · ');

  return (
    <Link
      to={`/channel/${encodeURIComponent(channel.id)}`}
      className="nisbet-card nisbet-card--framed"
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 16,
        padding: 20,
        textDecoration: 'none',
      }}
    >
      <Octagon size={64} fill="var(--nb-bg-recessed)" stroke="var(--nb-hairline)">
        {!avatarFailed && channel.avatar ? (
          <img
            src={channel.avatar}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setAvatarFailed(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <MurakebeOctagonMark size={28} />
        )}
      </Octagon>

      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '2px 10px' }}>
          <h3
            style={{
              margin: 0,
              fontSize: 16,
              fontWeight: 600,
              letterSpacing: '-0.01em',
              color: 'var(--nb-text-primary)',
            }}
          >
            {channel.name}
          </h3>
          {meta ? (
            <span
              className="nisbet-nums"
              style={{ fontSize: 11, color: 'var(--nb-text-secondary)' }}
            >
              {meta}
            </span>
          ) : null}
        </div>

        {channel.description ? (
          <p
            style={{
              margin: '6px 0 0',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              fontSize: 13,
              lineHeight: 1.55,
              color: 'var(--nb-text-secondary)',
            }}
          >
            {channel.description}
          </p>
        ) : null}

        <p className="nisbet-overline" style={{ margin: '10px 0 0', color: 'var(--nb-turkuaz)' }}>
          {t('common.openChannel')}
        </p>
      </div>
    </Link>
  );
}

export function ChannelRowSkeleton() {
  return (
    <div className="nisbet-card nisbet-card--framed" aria-hidden="true" style={{ padding: 20 }}>
      <div style={{ display: 'flex', gap: 16 }}>
        <div style={{ width: 64, height: 64, background: 'var(--nb-bg-recessed)' }} />
        <div style={{ flex: 1 }}>
          <div style={{ height: 14, width: '55%', background: 'var(--nb-bg-recessed)' }} />
          <div
            style={{ height: 12, width: '80%', marginTop: 10, background: 'var(--nb-bg-recessed)' }}
          />
        </div>
      </div>
    </div>
  );
}
