import { Megaphone, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { MARK_PATHS } from '@/components/MurakebeMark';
import { Octagon } from '@/components/nisbet';

interface PlaybackChoiceProps {
  thumbnail: string | null;
  title: string;
  onClean: () => void;
  onAds: () => void;
}

/**
 * Shown before every video. The choice is deliberately not remembered: it is
 * the one decision the app asks the viewer to make for themselves each time.
 */
export function PlaybackChoice({ thumbnail, title, onClean, onAds }: PlaybackChoiceProps) {
  const { t } = useTranslation();

  return (
    <div
      className="nb-frame nb-frame-lg nb-frame--panel relative overflow-hidden"
      style={{ '--nb-frame-fill': 'var(--nb-murekkep)' } as React.CSSProperties}
    >
      {thumbnail ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center opacity-[0.22] blur-2xl"
          style={{ backgroundImage: `url(${thumbnail})` }}
        />
      ) : null}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent,color-mix(in_srgb,var(--nb-murekkep)_86%,transparent))]"
      />

      <div className="relative flex flex-col items-center px-5 py-10 text-center sm:px-8 sm:py-14">
        <Octagon size={54} fill="var(--nb-bg-recessed)" stroke="var(--nb-altin)">
          <svg viewBox="0 0 96 96" width={28} height={28} aria-hidden="true">
            <path d={MARK_PATHS.COMPACT} fill="var(--nb-altin)" strokeLinejoin="round" />
            <path d={MARK_PATHS.PLAY} fill="var(--nb-turkuaz)" />
          </svg>
        </Octagon>
        <p className="nb-overline mt-6">{t('playback.eyebrow')}</p>
        <h2 className="mt-2 max-w-lg text-[24px] font-semibold leading-tight text-fg sm:text-[30px]">
          {t('playback.title')}
        </h2>
        <p className="mt-2.5 max-w-md text-[13px] leading-relaxed text-muted">
          {t('playback.message')}
        </p>
        <p className="mt-3 line-clamp-1 max-w-lg text-[11.5px] text-faint">{title}</p>

        <div className="mt-7 grid w-full max-w-xl gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={onClean}
            className="group flex items-start gap-3 bg-gold px-4 py-3.5 text-left text-[var(--nb-on-accent)] transition-colors duration-[var(--dur-instant)] hover:bg-gold-bright"
          >
            <Play
              size={17}
              strokeWidth={2}
              aria-hidden="true"
              className="mt-0.5 shrink-0"
              fill="currentColor"
            />
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold leading-tight">
                {t('playback.clean')}
              </span>
              <span className="mt-1 block text-[11px] leading-snug text-[var(--nb-on-accent)]/70">
                {t('playback.cleanHint')}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onAds}
            className="nb-frame nb-frame-sm nb-frame--card group flex items-start gap-3 px-4 py-3.5 text-left text-fg transition-colors duration-[var(--dur-instant)] hover:[--nb-frame-fill:var(--nb-bg-recessed)]"
          >
            <Megaphone
              size={17}
              strokeWidth={1.8}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-gold-bright"
            />
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold leading-tight">
                {t('playback.ads')}
              </span>
              <span className="mt-1 block text-[11px] leading-snug text-white/50">
                {t('playback.adsHint')}
              </span>
            </span>
          </button>
        </div>

        <p className="mt-5 max-w-md text-[11.5px] leading-relaxed text-muted">
          {t('playback.riskNote')}{' '}
          <Link
            to="/why-clean"
            className="inline-flex min-h-8 items-center font-medium text-gold underline decoration-gold/40 underline-offset-2 transition-colors hover:text-gold-bright"
          >
            {t('playback.why')}
          </Link>
        </p>
      </div>
    </div>
  );
}
