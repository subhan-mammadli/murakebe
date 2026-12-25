import {
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  Undo2,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PageFooterNote, PageShell, Panel, SectionTitle, StatusBar } from '@/components/PageShell';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLanguage } from '@/i18n/useLanguage';
import { formatDay, formatLongDate, localeFor } from '@/lib/format';
import {
  addRoutine,
  addTask,
  ensureToday,
  moveTask,
  pastTaskDates,
  removeRoutine,
  removeTask,
  restoreRoutine,
  restoreTask,
  tasksFor,
  toggleRoutine,
  toggleTask,
  updateTask,
  useDaySummary,
  useTasks,
} from '@/lib/tasks';
import {
  dateKey,
  MAX_ROUTINE_INTERVAL,
  normalizeInterval,
  type Routine,
  type RoutineSchedule,
  type Task,
} from '@/lib/tasks-core';
import { cn } from '@/lib/utils';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;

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
  locale,
  onToggle,
  onRemove,
  onSave,
  onMoveUp,
  onMoveDown,
}: {
  task: Task;
  locale: string;
  onToggle: () => void;
  onRemove: () => void;
  onSave: (patch: { title: string; note?: string; time?: string }) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [note, setNote] = useState(task.note ?? '');
  const [time, setTime] = useState(task.time ?? '');
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) titleRef.current?.focus();
  }, [editing]);

  const startEdit = () => {
    setTitle(task.title);
    setNote(task.note ?? '');
    setTime(task.time ?? '');
    setEditing(true);
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    onSave({ title, note, time });
    setEditing(false);
  };

  if (editing) {
    return (
      <li style={{ display: 'block' }}>
        <form onSubmit={save} style={{ display: 'grid', gap: 8, padding: '4px 0' }}>
          <label className="nisbet-field">
            <span className="nisbet-field-label">{t('tasks.edit')}</span>
            <span className="nisbet-input">
              <input
                ref={titleRef}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={160}
              />
            </span>
          </label>
          <span className="nisbet-input">
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t('tasks.notePlaceholder')}
              aria-label={t('tasks.notePlaceholder')}
              maxLength={2000}
            />
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <span className="nisbet-input" style={{ width: 168, flex: '0 0 auto' }}>
              <Clock size={14} strokeWidth={1.8} aria-hidden="true" />
              <input
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                aria-label={t('tasks.timeLabel')}
              />
            </span>
            <button
              type="submit"
              disabled={!title.trim()}
              className="nisbet-btn nisbet-btn--primary nisbet-btn--sm"
            >
              {t('tasks.saveEdit')}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm"
            >
              {t('common.cancel')}
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-label={task.done ? t('tasks.markOpen') : t('tasks.markDone')}
        aria-pressed={task.done}
        className="page-check"
      >
        <span className="page-check-box">
          <span>
            <Check size={13} strokeWidth={2.6} aria-hidden="true" />
          </span>
        </span>
      </button>

      <div style={{ minWidth: 0, flex: 1 }}>
        <p
          style={{
            margin: 0,
            fontSize: 13.5,
            lineHeight: 1.45,
            overflowWrap: 'anywhere',
            color: task.done ? 'var(--nb-text-secondary)' : 'var(--nb-text-primary)',
            textDecoration: task.done ? 'line-through' : 'none',
            textDecorationColor: 'var(--nb-text-secondary)',
          }}
        >
          {task.title}
        </p>
        {task.note ? (
          <p
            style={{
              margin: '4px 0 0',
              fontSize: 11.5,
              lineHeight: 1.55,
              color: 'var(--nb-text-secondary)',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
            }}
          >
            {task.note}
          </p>
        ) : null}
        <div
          style={{
            marginTop: 6,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {task.carriedFrom ? (
            <span className="nisbet-badge nisbet-badge--gold">
              {t('tasks.carriedFrom', { date: formatLongDate(task.carriedFrom, locale) })}
            </span>
          ) : null}
          {task.routineId ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 10.5,
                color: 'var(--nb-text-secondary)',
              }}
            >
              <Repeat size={11} strokeWidth={2} aria-hidden="true" />
              {t('tasks.fromRoutine')}
            </span>
          ) : null}
          {task.time ? (
            <span
              className="nisbet-mono nisbet-nums"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                color: 'var(--nb-text-primary)',
              }}
            >
              <Clock size={11} strokeWidth={1.8} aria-hidden="true" />
              {task.time}
            </span>
          ) : null}
          {onMoveUp || onMoveDown ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <button
                type="button"
                onClick={onMoveUp}
                disabled={!onMoveUp}
                aria-label={t('tasks.moveUp')}
                title={t('tasks.moveUp')}
                className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost page-move-btn"
              >
                <ChevronUp size={13} strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onMoveDown}
                disabled={!onMoveDown}
                aria-label={t('tasks.moveDown')}
                title={t('tasks.moveDown')}
                className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost page-move-btn"
              >
                <ChevronDown size={13} strokeWidth={2} aria-hidden="true" />
              </button>
            </span>
          ) : null}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
        {!task.done ? (
          <button
            type="button"
            onClick={startEdit}
            aria-label={t('tasks.edit')}
            title={t('tasks.edit')}
            className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost page-icon-btn"
          >
            <Pencil size={14} strokeWidth={1.8} aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('tasks.remove')}
          title={t('tasks.remove')}
          className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost page-icon-btn"
        >
          <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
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
    <li>
      <span
        aria-hidden="true"
        className={cn('grid shrink-0 place-items-center', routine.active ? 'gold-text' : undefined)}
        style={{
          width: 24,
          height: 24,
          marginTop: 1,
          background: 'var(--nb-hairline-slate)',
          color: routine.active ? undefined : 'var(--nb-text-secondary)',
          clipPath:
            'polygon(4px 0, calc(100% - 4px) 0, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 0 calc(100% - 4px), 0 4px)',
        }}
      >
        <Repeat size={12} strokeWidth={2} />
      </span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <p
          style={{
            margin: 0,
            fontSize: 13.5,
            lineHeight: 1.45,
            overflowWrap: 'anywhere',
            color: routine.active ? 'var(--nb-text-primary)' : 'var(--nb-text-secondary)',
          }}
        >
          {routine.title}
        </p>
        {routine.note ? (
          <p
            style={{
              margin: '4px 0 0',
              fontSize: 11.5,
              lineHeight: 1.55,
              color: 'var(--nb-text-secondary)',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
            }}
          >
            {routine.note}
          </p>
        ) : null}
        <p
          style={{
            margin: '4px 0 0',
            fontSize: 10.5,
            letterSpacing: '0.06em',
            color: 'var(--nb-text-secondary)',
          }}
        >
          {scheduleText(routine.schedule, t)}
        </p>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
        <button
          type="button"
          onClick={onToggle}
          className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
        >
          <span>{routine.active ? t('tasks.pause') : t('tasks.resume')}</span>
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('tasks.removeRoutine')}
          title={t('tasks.removeRoutine')}
          className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost page-icon-btn"
        >
          <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

function RoutineForm() {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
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
              every: normalizeInterval(Number.parseInt(every, 10) || 1),
              startDate: dateKey(),
            }
          : { kind: 'daily' };
    addRoutine({ title, note, schedule });
    setTitle('');
    setNote('');
  };

  return (
    <form
      onSubmit={submit}
      style={{
        marginTop: 16,
        paddingTop: 16,
        borderTop: '1px solid var(--nb-divider)',
        display: 'grid',
        gap: 10,
      }}
    >
      <div style={{ display: 'grid', gap: 8 }}>
        <span className="nisbet-input">
          <Plus size={14} strokeWidth={1.8} aria-hidden="true" />
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t('tasks.routinePlaceholder')}
            aria-label={t('tasks.routinePlaceholder')}
            maxLength={160}
          />
        </span>
        <span className="nisbet-input">
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t('tasks.routineNotePlaceholder')}
            aria-label={t('tasks.routineNotePlaceholder')}
            maxLength={2000}
          />
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <span className="nisbet-input nisbet-input--select" style={{ flex: '1 1 190px' }}>
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as typeof kind)}
            aria-label={t('tasks.scheduleLabel')}
          >
            <option value="daily">{t('tasks.everyDay')}</option>
            <option value="weekdays">{t('tasks.selectedDays')}</option>
            <option value="interval">{t('tasks.interval')}</option>
          </select>
        </span>

        {kind === 'interval' ? (
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12,
              color: 'var(--nb-text-secondary)',
            }}
          >
            {t('tasks.intervalLabel')}
            <span className="nisbet-input" style={{ width: 84 }}>
              <input
                type="number"
                min={1}
                max={MAX_ROUTINE_INTERVAL}
                inputMode="numeric"
                value={every}
                onChange={(event) => setEvery(event.target.value)}
                onBlur={() => setEvery(String(normalizeInterval(Number.parseInt(every, 10) || 1)))}
              />
            </span>
            {t('tasks.intervalUnit')}
          </label>
        ) : null}
      </div>

      {kind === 'weekdays' ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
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
                className={cn('nisbet-chip', active && 'nisbet-chip--active')}
              >
                {t(`tasks.day_${day}` as 'tasks.day_0')}
              </button>
            );
          })}
        </div>
      ) : null}

      <div>
        <button
          type="submit"
          disabled={!title.trim() || (kind === 'weekdays' && days.length === 0)}
          className="nisbet-btn nisbet-btn--primary"
        >
          <Plus size={14} strokeWidth={2} aria-hidden="true" />
          {t('tasks.addRoutine')}
        </button>
      </div>
    </form>
  );
}

export function TasksPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = localeFor(language);
  const summary = useDaySummary();
  const state = useTasks();
  const [input, setInput] = useState('');
  const [time, setTime] = useState('');
  const [showDone, setShowDone] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: recompute when past opens or the stored list changes
  const history = useMemo(() => {
    if (!pastOpen) return [];
    return pastTaskDates()
      .map((date) => ({ date, tasks: tasksFor(date) }))
      .filter((entry) => entry.tasks.length > 0);
  }, [pastOpen, state]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!input.trim()) return;
    addTask(input, undefined, time || undefined);
    setInput('');
    setTime('');
  };

  const toggleOne = (task: Task) => {
    toggleTask(task.id);
    if (!task.done) {
      setNotice({
        text: t('tasks.markedDone'),
        undo: () => {
          toggleTask(task.id);
          setNotice(null);
        },
      });
    } else {
      setNotice(null);
    }
  };

  const removeOne = (task: Task) => {
    const removed = removeTask(task.id);
    if (!removed) return;
    setNotice({
      text: t('tasks.removed'),
      undo: () => {
        restoreTask(removed);
        setNotice(null);
      },
    });
  };

  const removeRoutineOne = (routine: Routine) => {
    const removed = removeRoutine(routine.id);
    if (!removed) return;
    setNotice({
      text: t('tasks.routineRemoved'),
      undo: () => {
        restoreRoutine(removed);
        setNotice(null);
      },
    });
  };

  const moveProps = (task: Task, list: Task[]) => {
    if (task.time) return {};
    const movable = list.filter((item) => !item.time);
    const index = movable.findIndex((item) => item.id === task.id);
    return {
      ...(index > 0 ? { onMoveUp: () => moveTask(task.id, 'up') } : {}),
      ...(index >= 0 && index < movable.length - 1
        ? { onMoveDown: () => moveTask(task.id, 'down') }
        : {}),
    };
  };

  const taskRow = (task: Task, list: Task[]) => (
    <TaskRow
      key={task.id}
      task={task}
      locale={locale}
      onToggle={() => toggleOne(task)}
      onRemove={() => removeOne(task)}
      onSave={(patch) => updateTask(task.id, patch)}
      {...moveProps(task, list)}
    />
  );

  const openEmpty =
    summary.today.length === 0 && summary.carried.length === 0
      ? summary.done.length > 0
        ? t('tasks.allDone')
        : t('tasks.emptyToday')
      : null;

  return (
    <PageShell
      eyebrow={t('tasks.eyebrow')}
      title={t('tasks.title')}
      intro={`${formatDay(dateKey(), locale)} · ${t('tasks.summary', { count: summary.remaining })}`}
    >
      {notice ? (
        <StatusBar>
          <span>{notice.text}</span>
          {notice.undo ? (
            <button
              type="button"
              onClick={notice.undo}
              className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm"
              style={{ marginInlineStart: 'auto' }}
            >
              <Undo2 size={13} strokeWidth={1.9} aria-hidden="true" />
              {t('common.undo')}
            </button>
          ) : null}
        </StatusBar>
      ) : null}

      <Panel>
        <form onSubmit={submit} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <span className="nisbet-input" style={{ flex: '1 1 220px' }}>
            <Plus size={15} strokeWidth={1.8} aria-hidden="true" />
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t('tasks.addPlaceholder')}
              aria-label={t('tasks.addPlaceholder')}
              maxLength={160}
            />
          </span>
          <span
            className="nisbet-input"
            style={{ flex: '0 0 150px', width: 150 }}
            title={t('tasks.timeLabel')}
          >
            <Clock size={14} strokeWidth={1.8} aria-hidden="true" />
            <input
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              aria-label={t('tasks.timeLabel')}
            />
          </span>
          <button
            type="submit"
            disabled={!input.trim()}
            className="nisbet-btn nisbet-btn--primary"
            style={{ flexShrink: 0 }}
          >
            <Plus size={14} strokeWidth={2} aria-hidden="true" />
            {t('tasks.add')}
          </button>
        </form>

        {summary.carried.length > 0 ? (
          <div style={{ marginTop: 20 }}>
            <p className="nisbet-overline" style={{ margin: 0 }}>
              {t('tasks.carried')}
            </p>
            <ul className="page-list" style={{ marginTop: 4 }}>
              {summary.carried.map((task) => taskRow(task, summary.carried))}
            </ul>
          </div>
        ) : null}

        {summary.today.length > 0 || summary.carried.length === 0 ? (
          <div style={{ marginTop: summary.carried.length > 0 ? 16 : 20 }}>
            <p className="nisbet-overline" style={{ margin: 0 }}>
              {t('tasks.open')}
            </p>
            {summary.today.length > 0 ? (
              <ul className="page-list" style={{ marginTop: 4 }}>
                {summary.today.map((task) => taskRow(task, summary.today))}
              </ul>
            ) : (
              <p
                style={{
                  margin: '10px 0 0',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12.5,
                  lineHeight: 1.55,
                  color: 'var(--nb-text-secondary)',
                }}
              >
                <StarMark size={5} className="gold-text" />
                {openEmpty}
              </p>
            )}
          </div>
        ) : null}

        {summary.done.length > 0 ? (
          <div
            style={{
              marginTop: 16,
              borderTop: '1px solid var(--nb-divider)',
              paddingTop: 8,
            }}
          >
            <button
              type="button"
              onClick={() => setShowDone((value) => !value)}
              aria-expanded={showDone}
              style={{
                display: 'flex',
                width: '100%',
                minHeight: 44,
                alignItems: 'center',
                gap: 8,
                padding: 0,
                border: 0,
                background: 'none',
                color: 'var(--nb-text-secondary)',
                fontSize: 12,
                fontWeight: 500,
                textAlign: 'start',
                cursor: 'pointer',
              }}
            >
              {t('tasks.completed', { count: summary.done.length })}
              <ChevronDown
                size={14}
                strokeWidth={1.8}
                aria-hidden="true"
                style={{
                  marginInlineStart: 'auto',
                  transform: showDone ? 'rotate(180deg)' : undefined,
                  transition: 'transform 120ms var(--nb-ease-kamish)',
                }}
              />
            </button>
            {showDone ? (
              <ul className="page-list page-list--tight">
                {summary.done.map((task) => taskRow(task, summary.done))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </Panel>

      <Panel>
        <SectionTitle
          icon={<Repeat size={16} strokeWidth={1.7} />}
          meta={
            state.routines.length > 0 ? (
              <span
                className="nisbet-mono nisbet-nums"
                style={{ fontSize: 11, color: 'var(--nb-text-secondary)' }}
              >
                {state.routines.length}
              </span>
            ) : null
          }
        >
          {t('tasks.routinesTitle')}
        </SectionTitle>
        <p
          style={{
            margin: '6px 0 0',
            maxWidth: '38rem',
            fontSize: 12,
            lineHeight: 1.65,
            color: 'var(--nb-text-secondary)',
          }}
        >
          {t('tasks.routinesNote')}
        </p>

        {state.routines.length === 0 ? (
          <p style={{ margin: '14px 0 0', fontSize: 12.5, color: 'var(--nb-text-secondary)' }}>
            {t('tasks.noRoutines')}
          </p>
        ) : (
          <ul className="page-list" style={{ marginTop: 6 }}>
            {state.routines.map((routine) => (
              <RoutineRow
                key={routine.id}
                routine={routine}
                onToggle={() => toggleRoutine(routine.id)}
                onRemove={() => removeRoutineOne(routine)}
              />
            ))}
          </ul>
        )}

        <RoutineForm />
      </Panel>

      <Panel>
        <button
          type="button"
          onClick={() => setPastOpen((value) => !value)}
          aria-expanded={pastOpen}
          style={{
            display: 'flex',
            width: '100%',
            minHeight: 44,
            alignItems: 'center',
            gap: 10,
            padding: 0,
            border: 0,
            background: 'none',
            textAlign: 'start',
            cursor: 'pointer',
          }}
        >
          <CalendarCheck size={16} strokeWidth={1.6} className="gold-text" aria-hidden="true" />
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--nb-text-primary)' }}>
            {t('tasks.pastTitle')}
          </span>
          <ChevronDown
            size={15}
            strokeWidth={1.8}
            aria-hidden="true"
            style={{
              marginInlineStart: 'auto',
              color: 'var(--nb-text-secondary)',
              transform: pastOpen ? 'rotate(180deg)' : undefined,
              transition: 'transform 120ms var(--nb-ease-kamish)',
            }}
          />
        </button>
        {pastOpen ? (
          history.length === 0 ? (
            <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--nb-text-secondary)' }}>
              {t('tasks.pastEmpty')}
            </p>
          ) : (
            <div style={{ marginTop: 12, display: 'grid', gap: 18 }}>
              {history.map((entry) => (
                <div key={entry.date}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      justifyContent: 'space-between',
                      gap: 12,
                    }}
                  >
                    <p
                      className="nisbet-overline"
                      style={{ margin: 0, letterSpacing: '0.06em', textTransform: 'none' }}
                    >
                      {formatDay(entry.date, locale, true)}
                    </p>
                    <span
                      className="nisbet-mono nisbet-nums"
                      style={{ fontSize: 10.5, color: 'var(--nb-text-secondary)' }}
                    >
                      {t('tasks.pastCount', { count: entry.tasks.length })}
                    </span>
                  </div>
                  <ul className="page-list page-list--tight">
                    {entry.tasks.map((task) => (
                      <li key={task.id} style={{ alignItems: 'center', gap: 8, padding: '6px 0' }}>
                        {task.time ? (
                          <span
                            className="nisbet-mono nisbet-nums"
                            style={{
                              flexShrink: 0,
                              fontSize: 11,
                              color: 'var(--nb-text-secondary)',
                            }}
                          >
                            {task.time}
                          </span>
                        ) : null}
                        {task.done ? (
                          <>
                            <Check
                              size={12}
                              strokeWidth={2.2}
                              className="accent-text"
                              aria-hidden="true"
                              style={{ flexShrink: 0 }}
                            />
                            <span className="nisbet-sr-only">{t('tasks.done')}</span>
                          </>
                        ) : null}
                        <span
                          style={{
                            minWidth: 0,
                            fontSize: 12.5,
                            lineHeight: 1.45,
                            overflowWrap: 'anywhere',
                            color: task.done
                              ? 'var(--nb-text-secondary)'
                              : 'var(--nb-text-primary)',
                            textDecoration: task.done ? 'line-through' : 'none',
                          }}
                        >
                          {task.title}
                        </span>
                        <span
                          style={{
                            marginInlineStart: 'auto',
                            flexShrink: 0,
                            display: 'inline-flex',
                            gap: 4,
                            fontSize: 10.5,
                            color: 'var(--nb-text-secondary)',
                          }}
                        >
                          {task.carriedFrom ? <StarMark size={4} className="gold-text" /> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )
        ) : null}
      </Panel>

      <PageFooterNote>
        {t('tasks.localNote')}{' '}
        <Link to="/settings" className="page-link">
          {t('common.settings')}
        </Link>
      </PageFooterNote>
    </PageShell>
  );
}
