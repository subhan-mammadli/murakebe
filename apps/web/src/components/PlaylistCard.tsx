import type { ChannelPlaylist } from '@murakebe/shared';
import { ListVideo } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { StarMark } from '@/components/StarMark';

/**
 * Playlist card on a channel page. Uses the same layered result frame as
 * search cards: outer hairline + inner surface both clipped at chamfers so
 * hover and focus stay visible without a border on a clipped element.
 */
export function PlaylistCard({ playlist }: { playlist: ChannelPlaylist }) {
  const [failed, setFailed] = useState(false);
  const showImage = !failed && Boolean(playlist.thumbnail);

  return (
    <Link
      to={`/playlist/${encodeURIComponent(playlist.id)}`}
      className="nisbet-media search-result-card search-result-enter"
    >
      <div className="search-result-card-inner">
        <div className="nisbet-media-thumb">
          {showImage ? (
            <img
              src={playlist.thumbnail ?? undefined}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setFailed(true)}
              className="search-card-thumb-img"
            />
          ) : (
            <StarMark size={24} className="gold-text" aria-hidden="true" />
          )}

          <span className="nisbet-media-play" aria-hidden="true">
            <ListVideo size={17} strokeWidth={1.8} />
          </span>

          {playlist.videoCountText ? (
            <span
              className="nisbet-badge nisbet-on-media nisbet-nums"
              style={{ position: 'absolute', insetInlineEnd: 10, bottom: 10 }}
            >
              {playlist.videoCountText}
            </span>
          ) : null}
        </div>

        <div className="nisbet-media-body search-card-body">
          <h3 className="nisbet-media-title search-card-title">{playlist.title}</h3>
        </div>
      </div>
    </Link>
  );
}
