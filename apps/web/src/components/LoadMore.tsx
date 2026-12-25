import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

interface LoadMoreProps {
  loading: boolean;
  failed: boolean;
  onClick: () => void;
  className?: string;
}

/**
 * Pagination is explicit: one quiet button at the end of the list. No
 * infinite scroll, no "you might also like" tail.
 */
export function LoadMore({ loading, failed, onClick, className }: LoadMoreProps) {
  const { t } = useTranslation();

  return (
    <div className={cn('flex flex-col items-center gap-2.5 py-9', className)}>
      {failed ? (
        <p role="alert" style={{ fontSize: 12, color: 'var(--nb-text-warm)' }}>
          {t('errors.load_more_failed')}
        </p>
      ) : null}
      <button
        type="button"
        onClick={onClick}
        disabled={loading}
        aria-busy={loading}
        className="nisbet-btn nisbet-btn--secondary search-load-more"
      >
        {/* Framed buttons style a single direct span child; keep the dot inside it. */}
        <span>
          {failed ? (
            <RefreshCw size={12} strokeWidth={1.9} aria-hidden="true" />
          ) : (
            <span className="nisbet-status-dot" aria-hidden="true" />
          )}
          <span>
            {loading
              ? t('common.loadingMore')
              : failed
                ? t('common.tryAgain')
                : t('common.loadMore')}
          </span>
        </span>
      </button>
    </div>
  );
}
