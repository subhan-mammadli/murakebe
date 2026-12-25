import { Megaphone, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { Chamfer, MurakebeLogo } from '@/components/nisbet';

interface PlaybackChoiceProps {
  thumbnail: string | null;
  title: string;
  onClean: () => void;
  onAds: () => void;
}

/**
 * Shown before every video. The choice is deliberately not remembered: it is
 * the one decision the app asks the viewer to make for themselves each time.
 * The panel is always ink-dark (like the player), whatever the theme.
 */
export function PlaybackChoice({ thumbnail, title, onClean, onAds }: PlaybackChoiceProps) {
  const { t } = useTranslation();

  return (
    <Chamfer c={14} line="var(--nb-hairline)" surface="#090E17" style={{ position: 'relative' }}>
      <div style={{ position: 'relative', overflow: 'hidden' }}>
        {thumbnail ? (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `url(${thumbnail})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              opacity: 0.22,
              filter: 'blur(24px)',
            }}
          />
        ) : null}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(ellipse at center, rgba(9,14,23,0.35), rgba(9,14,23,0.88))',
          }}
        />

        <div
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '40px 20px',
            textAlign: 'center',
          }}
        >
          <MurakebeLogo size={64} />
          <p className="nisbet-overline" style={{ margin: '20px 0 0', color: '#8B9BB4' }}>
            {t('playback.eyebrow')}
          </p>
          <h2
            style={{
              margin: '10px 0 0',
              maxWidth: '34ch',
              fontFamily: "'Plus Jakarta Sans Variable', var(--nb-font-sans)",
              fontSize: 'clamp(24px, 4vw, 32px)',
              fontWeight: 600,
              letterSpacing: '-0.02em',
              lineHeight: 1.2,
              color: '#EFEBDB',
            }}
          >
            {t('playback.title')}
          </h2>
          <p
            style={{
              margin: '12px 0 0',
              maxWidth: '52ch',
              fontSize: 13.5,
              lineHeight: 1.6,
              color: '#A6B4C9',
            }}
          >
            {t('playback.message')}
          </p>
          <p
            className="nisbet-mono"
            style={{
              margin: '12px 0 0',
              maxWidth: '44ch',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontSize: 11.5,
              color: '#8B9BB4',
            }}
          >
            {title}
          </p>

          <div
            style={{
              marginTop: 28,
              display: 'grid',
              alignItems: 'stretch',
              gap: 12,
              width: '100%',
              maxWidth: 560,
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))',
            }}
          >
            <button type="button" onClick={onClean} className="choice-card">
              <Play
                size={17}
                strokeWidth={2}
                aria-hidden="true"
                fill="currentColor"
                style={{ marginTop: 2, flexShrink: 0 }}
              />
              <span style={{ minWidth: 0 }}>
                <span className="choice-card__title">{t('playback.clean')}</span>
                <span className="choice-card__hint" style={{ color: 'rgba(9,14,23,0.82)' }}>
                  {t('playback.cleanHint')}
                </span>
              </span>
            </button>

            <button type="button" onClick={onAds} className="choice-frame">
              <span className="choice-frame__inner">
                <Megaphone
                  size={17}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  style={{ marginTop: 2, flexShrink: 0, color: '#C5A862' }}
                />
                <span style={{ minWidth: 0 }}>
                  <span className="choice-card__title">{t('playback.ads')}</span>
                  <span className="choice-card__hint" style={{ color: '#A6B4C9' }}>
                    {t('playback.adsHint')}
                  </span>
                </span>
              </span>
            </button>
          </div>

          <p
            style={{
              margin: '20px 0 0',
              maxWidth: '52ch',
              fontSize: 11.5,
              lineHeight: 1.6,
              color: '#8B9BB4',
            }}
          >
            {t('playback.riskNote')}{' '}
            <Link
              to="/why-clean"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 32,
                color: '#2DD4BF',
                textDecoration: 'underline',
                textUnderlineOffset: 3,
              }}
            >
              {t('playback.why')}
            </Link>
          </p>
        </div>
      </div>
    </Chamfer>
  );
}
