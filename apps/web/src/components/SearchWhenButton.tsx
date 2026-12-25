import type { SearchDuration, SearchWhen } from '@murakebe/shared';
import { Clock, Timer } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { SearchFilterMenu, type SearchFilterOption } from '@/components/SearchFilterMenu';

export const WHEN_OPTIONS: SearchWhen[] = ['any', 'hour', 'today', 'week', 'month', 'year'];
export const DURATION_OPTIONS: SearchDuration[] = ['any', 'short', 'medium', 'long'];

const WHEN_LABEL_KEYS = {
  any: 'search.whenAny',
  hour: 'search.whenHour',
  today: 'search.whenToday',
  week: 'search.whenWeek',
  month: 'search.whenMonth',
  year: 'search.whenYear',
} as const satisfies Record<SearchWhen, string>;

const DURATION_LABEL_KEYS = {
  any: 'search.durationAny',
  short: 'search.durationShort',
  medium: 'search.durationMedium',
  long: 'search.durationLong',
} as const satisfies Record<SearchDuration, string>;

interface SearchWhenButtonProps {
  value: SearchWhen;
  onChange: (next: SearchWhen) => void;
  disabled?: boolean | undefined;
  disabledHint?: string | undefined;
  className?: string | undefined;
}

/** Upload-date filter for the current search; the choice resets on submit. */
export function SearchWhenButton({
  value,
  onChange,
  disabled = false,
  disabledHint,
  className,
}: SearchWhenButtonProps) {
  const { t } = useTranslation();
  const options: SearchFilterOption<SearchWhen>[] = WHEN_OPTIONS.map((option) => ({
    value: option,
    label: t(WHEN_LABEL_KEYS[option]),
  }));

  return (
    <SearchFilterMenu
      icon={Clock}
      label={t('search.whenLabel')}
      summary={t(WHEN_LABEL_KEYS[value])}
      options={options}
      value={value}
      defaultValue="any"
      onChange={onChange}
      clearLabel={t('search.whenClear')}
      disabled={disabled}
      disabledHint={disabledHint}
      className={className}
    />
  );
}

interface SearchDurationButtonProps {
  value: SearchDuration;
  onChange: (next: SearchDuration) => void;
  disabled?: boolean | undefined;
  className?: string | undefined;
}

/** Video-length filter. Only rendered for the video results tab. */
export function SearchDurationButton({
  value,
  onChange,
  disabled = false,
  className,
}: SearchDurationButtonProps) {
  const { t } = useTranslation();
  const options: SearchFilterOption<SearchDuration>[] = DURATION_OPTIONS.map((option) => ({
    value: option,
    label: t(DURATION_LABEL_KEYS[option]),
  }));

  return (
    <SearchFilterMenu
      icon={Timer}
      label={t('search.durationLabel')}
      summary={t(DURATION_LABEL_KEYS[value])}
      options={options}
      value={value}
      defaultValue="any"
      onChange={onChange}
      clearLabel={t('search.durationClear')}
      disabled={disabled}
      className={className}
    />
  );
}
