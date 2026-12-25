import type { ChannelSummary } from '@murakebe/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { MurakebeOctagonMark, Octagon } from '@/components/nisbet';
import { metaLine, usableText } from '@/lib/display';

interface ChannelRowProps {
  channel: ChannelSummary;
  enterDelay?: number;
}

/**
 * Channel result card. Uses the canonical framed card (outer line + inner
 * `.nisbet-card-body` surface), so text sits on the solid frame surface and
 * clears WCAG AA in both themes.
 */
export function ChannelRow({ channel, enterDelay = 0 }: ChannelRowProps) {
  const { t } = useTranslation();
  const [avatarFailed, setAvatarFailed] = useState(false);

  const name = usableText(channel.name);
  const meta = metaLine([channel.handle, channel.subscribersText, channel.videosText]);
  const description = usableText(channel.description);

  return (
    <Link
      to={`/channel/${encodeURIComponent(channel.id)}`}
      className="nisbet-card nisbet-card--framed search-card-frame search-result-enter"
      style={enterDelay ? { animationDelay: `${enterDelay}ms` } : undefined}
    >
      <div className="nisbet-card-body search-channel-body">
        <Octagon
          size={64}
          fill="var(--nb-bg-recessed)"
          stroke="var(--nb-hairline)"
          style={{ flexShrink: 0 }}
        >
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

        <div className="search-channel-text">
          {name ? <h3 className="search-channel-name">{name}</h3> : null}
          {meta ? <p className="search-channel-meta nisbet-nums">{meta}</p> : null}
          {description ? <p className="search-channel-desc">{description}</p> : null}
          <p className="nisbet-overline accent-text search-channel-open">
            {t('common.openChannel')}
          </p>
        </div>
      </div>
    </Link>
  );
}

export function ChannelRowSkeleton() {
  return (
    <div
      className="nisbet-card nisbet-card--framed search-card-frame search-skeleton"
      aria-hidden="true"
    >
      <div className="nisbet-card-body search-channel-body">
        <span className="nisbet-skeleton search-channel-skeleton-avatar" />
        <div className="search-channel-text" style={{ flex: 1 }}>
          <div className="nisbet-skeleton" style={{ height: 14, width: '48%' }} />
          <div className="nisbet-skeleton" style={{ height: 11, width: '64%', marginTop: 10 }} />
          <div className="nisbet-skeleton" style={{ height: 12, width: '92%', marginTop: 14 }} />
          <div className="nisbet-skeleton" style={{ height: 12, width: '72%', marginTop: 6 }} />
        </div>
      </div>
    </div>
  );
}
