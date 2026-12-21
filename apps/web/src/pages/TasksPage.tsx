import {
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { GirihPattern } from '@/components/GirihPattern';
import { StarDivider } from '@/components/Ornament';
import { SiteHeader } from '@/components/SiteHeader';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLanguage } from '@/i18n/useLanguage';
import {
  addRoutine,
  addTask,
  ensureToday,
  moveTask,
  pastTaskDates,
  removeRoutine,
  removeTask,
  setTaskTime,
  tasksFor,
  toggleRoutine,
  toggleTask,
  useDaySummary,
  useTasks,
} from '@/lib/tasks';
import { dateKey, type Routine, type RoutineSchedule, type Task } from '@/lib/tasks-core';
import { cn } from '@/lib/utils';

const INPUT =
  'w-full rounded-lg border border-line bg-surface/55 px-3.5 py-2 text-[13px] text-fg outline-none transition-colors placeholder:text-faint focus:border-gold/40';

const SECONDARY =
  'inline-flex items-center gap-1.5 rounded-none border border-line px-3 py-1.5 text-[11.5px] font-medium text-muted transition-colors hover:border-gold/35 hover:text-gold-bright';

const CARD = 'plaque relative rounded-[16px] p-5 sm:p-6';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;

function formatDay(date: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date(`${date}T00:00:00`));
  } catch {
    return date;
  }
}

function scheduleText(
  schedule: RoutineSchedule,
  t: ReturnType<typeof useTranslation>['t'],
): string {
  if (schedule.kind === 'daily') return t('tasks.everyDay');
  if (schedule.kind === 'weekdays') {
    const names = schedule.days
      .slice()
      .sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
      .map((day) => t(`tasks.day_${day}` as 'tasks.day_0'))
      .join(', ');
    return names || t('tasks.pickDays');
  }
  return t('tasks.everyN', { count: schedule.every });
}

function TaskRow({
  task,
  onToggle,
  onRemove,
  onMoveUp,
  onMoveDown,
}: {
  task: Task;
  onToggle: () => void;
  onRemove: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = language === 'tr' ? 'tr-TR' : 'en-US';
  return (
    <li className="group flex items-start gap-3 py-3">
      <button
        type="button"
        onClick={onToggle}
        aria-label={task.done ? t('tasks.markOpen') : t('tasks.markDone')}
        aria-pressed={task.done}
        className={cn(
          'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-none border transition-colors',
          task.done
            ? 'border-gold/60 bg-gold text-[var(--nb-on-accent)]'
            : 'border-line-strong text-transparent hover:border-gold/50 hover:text-gold/50',
        )}
      >
        <Check size={12} strokeWidth={2.4} aria-hidden="true" />
      </button>

      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'break-words text-[13.5px] leading-snug',
            task.done ? 'text-muted line-through decoration-muted/40' : 'text-fg',
          )}
        >
          {task.title}
        </p>
        {task.note ? (
          <p className="mt-1 whitespace-pre-wrap break-words text-[11.5px] leading-relaxed text-muted/85">
            {task.note}
          </p>
        ) : null}
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] tracking-wide text-faint">
          {task.carriedFrom ? (
            <span className="rounded-none border border-gold/25 bg-gold/[0.06] px-2 py-0.5 text-gold/85">
              {t('tasks.carriedFrom', { date: formatDay(task.carriedFrom, locale) })}
            </span>
          ) : null}
          {task.routineId ? (
            <span className="inline-flex items-center gap-1">
              <Repeat size={9} strokeWidth={2} aria-hidden="true" />
              {t('tasks.fromRoutine')}
            </span>
          ) : null}
          {task.time ? (
            <label className="inline-flex items-center gap-1 rounded-none border border-line px-2 py-0.5 text-gold/85">
              <Clock size={9} strokeWidth={2} aria-hidden="true" />
              <input
                type="time"
                value={task.time}
                onChange={(event) => setTaskTime(task.id, event.target.value || undefined)}
                aria-label={t('tasks.timeLabel')}
                className="w-[52px] bg-transparent text-[10.5px] tabular-nums text-gold/90 outline-none"
              />
            </label>
          ) : (
            <label className="inline-flex items-center gap-1 text-faint hover:text-muted">
              <Clock size={9} strokeWidth={2} aria-hidden="true" />
              <input
                type="time"
                value=""
                onChange={(event) => setTaskTime(task.id, event.target.value || undefined)}
                aria-label={t('tasks.timeLabel')}
                className="w-[52px] bg-transparent text-[10.5px] tabular-nums outline-none"
              />
            </label>
          )}
        </div>
      </div>

      {onMoveUp || onMoveDown ? (
        <div className="flex shrink-0 flex-col">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={!onMoveUp}
            aria-label={t('tasks.moveUp')}
            title={t('tasks.moveUp')}
            className="grid h-5 w-6 place-items-center rounded text-faint transition-colors hover:text-gold disabled:opacity-30"
          >
            <ChevronUp size={12} strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={!onMoveDown}
            aria-label={t('tasks.moveDown')}
            title={t('tasks.moveDown')}
            className="grid h-5 w-6 place-items-center rounded text-faint transition-colors hover:text-gold disabled:opacity-30"
          >
            <ChevronDown size={12} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <button
        type="button"
        onClick={onRemove}
        aria-label={t('tasks.remove')}
        title={t('tasks.remove')}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-none text-faint opacity-70 transition-colors hover:bg-surface-2 hover:text-danger group-hover:opacity-100"
      >
        <Trash2 size={13} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </li>
  );
}

function RoutineRow({
  routine,
  onToggle,
  onRemove,
}: {
  routine: Routine;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <li className="group flex items-start gap-3 py-3">
      <span
        aria-hidden="true"
        className={cn(
          'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-none border',
          routine.active ? 'border-gold/50 text-gold' : 'border-line text-faint',
        )}
      >
        <Repeat size={11} strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'break-words text-[13.5px] leading-snug',
            routine.active ? 'text-fg' : 'text-muted',
          )}
        >
          {routine.title}
        </p>
        <p className="mt-1 text-[10.5px] tracking-wide text-faint">
          {scheduleText(routine.schedule, t)}
        </p>
      </div>
      <button type="button" onClick={onToggle} className={SECONDARY}>
        {routine.active ? t('tasks.pause') : t('tasks.resume')}
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('tasks.removeRoutine')}
        title={t('tasks.removeRoutine')}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-none text-faint transition-colors hover:bg-surface-2 hover:text-danger"
      >
        <Trash2 size={13} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </li>
  );
}

function RoutineForm() {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'daily' | 'weekdays' | 'interval'>('daily');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [every, setEvery] = useState('2');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    if (kind === 'weekdays' && days.length === 0) return;
    const schedule: RoutineSchedule =
      kind === 'weekdays'
        ? {
            kind: 'weekdays',
            days: days.filter((day) => day >= 0 && day <= 6) as Array<0 | 1 | 2 | 3 | 4 | 5 | 6>,
          }
        : kind === 'interval'
          ? {
              kind: 'interval',
              every: Math.max(1, Number.parseInt(every, 10) || 1),
              startDate: dateKey(),
            }
          : { kind: 'daily' };
    addRoutine({ title, schedule });
    setTitle('');
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border-t border-line pt-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={t('tasks.routinePlaceholder')}
          aria-label={t('tasks.routinePlaceholder')}
          maxLength={160}
          className={INPUT}
        />
        <select
          value={kind}
          onChange={(event) => setKind(event.target.value as typeof kind)}
          aria-label={t('tasks.scheduleLabel')}
          className={`${INPUT} sm:w-44`}
        >
          <option value="daily">{t('tasks.everyDay')}</option>
          <option value="weekdays">{t('tasks.selectedDays')}</option>
          <option value="interval">{t('tasks.interval')}</option>
        </select>
      </div>

      {kind === 'weekdays' ? (
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map((day) => {
            const active = days.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setDays((current) =>
                    current.includes(day)
                      ? current.filter((value) => value !== day)
                      : [...current, day],
                  )
                }
                className={cn(
                  'rounded-none border px-2.5 py-1 text-[11px] transition-colors',
                  active
                    ? 'border-gold/50 bg-gold/10 text-gold-bright'
                    : 'border-line text-muted hover:text-fg',
                )}
              >
                {t(`tasks.day_${day}` as 'tasks.day_0')}
              </button>
            );
          })}
        </div>
      ) : null}

      {kind === 'interval' ? (
        <label className="flex items-center gap-2 text-[12px] text-muted">
          {t('tasks.intervalLabel')}
          <input
            type="number"
            min={1}
            max={60}
            value={every}
            onChange={(event) => setEvery(event.target.value)}
            className="w-20 rounded-lg border border-line bg-surface/55 px-2.5 py-1.5 text-[12px] text-fg outline-none focus:border-gold/40"
          />
        </label>
      ) : null}

      <button
        type="submit"
        disabled={kind === 'weekdays' && days.length === 0}
        className="btn-gold disabled:opacity-60"
      >
        <Plus size={13} strokeWidth={2} aria-hidden="true" />
        {t('tasks.addRoutine')}
      </button>
    </form>
  );
}

export function TasksPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = language === 'tr' ? 'tr-TR' : 'en-US';
  const summary = useDaySummary();
  const state = useTasks();
  const [input, setInput] = useState('');
  const [time, setTime] = useState('');
  const [showDone, setShowDone] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const [, setDayTick] = useState(0);

  useDocumentTitle(`${t('tasks.title')} — murakebe`);

  useEffect(() => {
    ensureToday();
    const tick = () => {
      ensureToday();
      setDayTick((value) => value + 1);
    };
    window.addEventListener('focus', tick);
    const timer = window.setInterval(tick, 60_000);
    return () => {
      window.removeEventListener('focus', tick);
      window.clearInterval(timer);
    };
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: recompute when the stored list changes
  const dates = useMemo(() => (pastOpen ? pastTaskDates() : []), [pastOpen, state]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!input.trim()) return;
    addTask(input, undefined, time || undefined);
    setInput('');
    setTime('');
  };

  return (
    <div className="relative flex min-h-svh flex-col overflow-x-clip">
      <GirihPattern />
      <SiteHeader back />

      <main className="relative mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <p className="eyebrow">{t('tasks.eyebrow')}</p>
        <h1 className="mt-2 font-serif text-[34px] leading-none tracking-[-0.02em] text-fg sm:text-[40px]">
          {t('tasks.title')}
        </h1>
        <p className="mt-3 text-[12px] text-muted">
          {formatDay(dateKey(), locale)} · {t('tasks.summary', { count: summary.remaining })}
        </p>

        <StarDivider className="mt-6" starSize={5} />

        <div className="mt-6 grid gap-4">
          <section className={CARD}>
            <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={t('tasks.addPlaceholder')}
                aria-label={t('tasks.addPlaceholder')}
                maxLength={160}
                className={INPUT}
              />
              <input
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                aria-label={t('tasks.timeLabel')}
                className={`${INPUT} sm:w-32`}
              />
              <button type="submit" className="btn-gold shrink-0">
                <Plus size={13} strokeWidth={2} aria-hidden="true" />
                {t('tasks.add')}
              </button>
            </form>

            {summary.carried.length > 0 ? (
              <div className="mt-5">
                <p className="eyebrow text-[9px] text-gold/75">{t('tasks.carried')}</p>
                <ul className="mt-1 divide-y divide-line/70">
                  {summary.carried.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      onToggle={() => toggleTask(task.id)}
                      onRemove={() => removeTask(task.id)}
                    />
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="mt-5">
              <p className="eyebrow text-[9px] text-faint">{t('tasks.open')}</p>
              {summary.today.length === 0 ? (
                <p className="mt-2 flex items-center gap-2 text-[12.5px] text-muted">
                  <StarMark size={5} className="text-gold/55" />
                  {t('tasks.allDone')}
                </p>
              ) : (
                <ul className="mt-1 divide-y divide-line/70">
                  {summary.today.map((task, index) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      onToggle={() => toggleTask(task.id)}
                      onRemove={() => removeTask(task.id)}
                      {...(index > 0 ? { onMoveUp: () => moveTask(task.id, 'up') } : {})}
                      {...(index < summary.today.length - 1
                        ? { onMoveDown: () => moveTask(task.id, 'down') }
                        : {})}
                    />
                  ))}
                </ul>
              )}
            </div>

            {summary.done.length > 0 ? (
              <div className="mt-4 border-t border-line pt-3">
                <button
                  type="button"
                  onClick={() => setShowDone((value) => !value)}
                  aria-expanded={showDone}
                  className="flex w-full items-center gap-2 text-[11.5px] font-medium text-muted"
                >
                  {t('tasks.completed', { count: summary.done.length })}
                  <ChevronDown
                    size={13}
                    strokeWidth={1.8}
                    className={cn('ml-auto transition-transform', showDone && 'rotate-180')}
                    aria-hidden="true"
                  />
                </button>
                {showDone ? (
                  <ul className="mt-1 divide-y divide-line/70">
                    {summary.done.map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        onToggle={() => toggleTask(task.id)}
                        onRemove={() => removeTask(task.id)}
                      />
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className={CARD}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-[21px] leading-none text-fg">
                  {t('tasks.routinesTitle')}
                </h2>
                <p className="mt-2 max-w-md text-[11.5px] leading-relaxed text-muted">
                  {t('tasks.routinesNote')}
                </p>
              </div>
              <Repeat size={18} strokeWidth={1.4} className="text-gold/60" aria-hidden="true" />
            </div>

            {state.routines.length === 0 ? (
              <p className="mt-4 text-[12.5px] text-muted">{t('tasks.noRoutines')}</p>
            ) : (
              <ul className="mt-3 divide-y divide-line/70">
                {state.routines.map((routine) => (
                  <RoutineRow
                    key={routine.id}
                    routine={routine}
                    onToggle={() => toggleRoutine(routine.id)}
                    onRemove={() => removeRoutine(routine.id)}
                  />
                ))}
              </ul>
            )}

            <RoutineForm />
          </section>

          <section className={CARD}>
            <button
              type="button"
              onClick={() => setPastOpen((value) => !value)}
              aria-expanded={pastOpen}
              className="flex min-h-8 w-full items-center gap-2 text-left"
            >
              <CalendarCheck
                size={15}
                strokeWidth={1.6}
                className="text-gold/70"
                aria-hidden="true"
              />
              <span className="text-[12.5px] font-medium text-fg">{t('tasks.pastTitle')}</span>
              <ChevronDown
                size={14}
                strokeWidth={1.8}
                className={cn('ml-auto text-muted transition-transform', pastOpen && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
            {pastOpen ? (
              dates.length === 0 ? (
                <p className="mt-3 text-[12px] text-muted">{t('tasks.pastEmpty')}</p>
              ) : (
                <div className="mt-3 space-y-4">
                  {dates.map((date) => (
                    <div key={date}>
                      <p className="text-[10.5px] uppercase tracking-[0.16em] text-faint">
                        {formatDay(date, locale)}
                      </p>
                      <ul className="mt-1 divide-y divide-line/70">
                        {tasksFor(date).map((task) => (
                          <li key={task.id} className="flex items-center gap-2 py-1.5">
                            <span
                              className={cn(
                                'text-[12px]',
                                task.done ? 'text-muted line-through' : 'text-fg',
                              )}
                            >
                              {task.title}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )
            ) : null}
          </section>
        </div>

        <p className="mt-8 text-center text-[11px] leading-relaxed text-muted/80">
          {t('tasks.localNote')}{' '}
          <Link
            to="/settings"
            className="inline-flex min-h-8 items-center text-gold/80 underline underline-offset-2"
          >
            {t('common.settings')}
          </Link>
        </p>
      </main>
    </div>
  );
}
