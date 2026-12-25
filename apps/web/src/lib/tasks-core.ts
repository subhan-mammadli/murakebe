/**
 * Pure date/routine maths for Today. Kept free of storage and React so a day
 * rollover, a weekday routine and an interval routine can be unit-tested.
 *
 * Dates are local calendar days in `YYYY-MM-DD` form. No streaks, points or
 * badges by design: this is a calm todo list, not a game.
 */

export type TaskId = string;

export interface Task {
  id: TaskId;
  title: string;
  note?: string;
  /** Local calendar day the task belongs to. */
  date: string;
  done: boolean;
  createdAt: number;
  completedAt?: number;
  /** Optional local time, `HH:mm`, for reminders and the day timeline. */
  time?: string;
  /** Manual order inside the day; lower comes first. */
  order?: number;
  /** Set when this task was generated from a routine. */
  routineId?: string;
  /** Original date when an unfinished one-off task was carried forward. */
  carriedFrom?: string;
  /** Date this task was carried to, so it is never carried twice. */
  carriedTo?: string;
}

export type RoutineSchedule =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: Array<0 | 1 | 2 | 3 | 4 | 5 | 6> }
  | { kind: 'interval'; every: number; startDate: string };

export interface Routine {
  id: string;
  title: string;
  note?: string;
  schedule: RoutineSchedule;
  startDate: string;
  active: boolean;
  createdAt: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Routine intervals stay within a sane, testable range. */
export const MAX_ROUTINE_INTERVAL = 60;

export function normalizeInterval(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_ROUTINE_INTERVAL, Math.max(1, Math.floor(value)));
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function parts(date: string): [number, number, number] {
  const [year = 1970, month = 1, day = 1] = date.split('-').map(Number);
  return [year, month, day];
}

/** Local calendar day for a timestamp, not UTC. */
export function dateKey(timestamp: number = Date.now()): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = parts(value);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** Calendar-day distance, immune to DST shifts. */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  const start = Date.UTC(fy, fm - 1, fd);
  const end = Date.UTC(ty, tm - 1, td);
  return Math.round((end - start) / DAY_MS);
}

export function addDays(date: string, amount: number): string {
  const [year, month, day] = parts(date);
  const next = new Date(year, month - 1, day + amount);
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
}

/** 0 = Sunday … 6 = Saturday, matching `Date.getDay()`. */
export function weekday(date: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  const [year, month, day] = parts(date);
  return new Date(year, month - 1, day).getDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

export function routineDueOn(routine: Routine, date: string): boolean {
  if (!routine.active || date < routine.startDate) return false;
  const schedule = routine.schedule;
  if (schedule.kind === 'daily') return true;
  if (schedule.kind === 'weekdays') return schedule.days.includes(weekday(date));
  const every = normalizeInterval(schedule.every);
  const offset = daysBetween(schedule.startDate, date);
  return offset >= 0 && offset % every === 0;
}

/** A stable id for one routine occurrence, so reopening a day cannot duplicate it. */
export function routineTaskId(routineId: string, date: string): string {
  return `${routineId}:${date}`;
}

export interface ReconcileInput {
  tasks: Task[];
  routines: Routine[];
  today: string;
  /** Monotonic timestamp for created tasks, injected for tests. */
  now: number;
  /** New id factory, injected for tests. */
  newId: () => string;
}

/**
 * Brings the list to today's state:
 * - creates today's routine occurrences once;
 * - carries yesterday's unfinished one-off tasks into today, keeping the
 *   original date in `carriedFrom` and never duplicating them;
 * - leaves completed tasks and past routine instances alone.
 */
export function reconcileTasks({ tasks, routines, today, now, newId }: ReconcileInput): Task[] {
  const next = tasks.map((task) => ({ ...task }));
  const byRoutineDate = new Set(
    next
      .filter((task): task is Task & { routineId: string } => typeof task.routineId === 'string')
      .map((task) => `${task.routineId}:${task.date}`),
  );

  for (const routine of routines) {
    if (!routineDueOn(routine, today)) continue;
    const key = `${routine.id}:${today}`;
    if (byRoutineDate.has(key)) continue;
    byRoutineDate.add(key);
    next.push({
      id: newId(),
      title: routine.title,
      ...(routine.note ? { note: routine.note } : {}),
      date: today,
      done: false,
      createdAt: now,
      routineId: routine.id,
    });
  }

  const carried = new Set(
    next
      .filter((task) => task.carriedFrom)
      .map((task) => `${task.routineId ?? 'task'}:${task.carriedFrom}:${task.title}`),
  );
  for (const task of next) {
    if (task.date >= today || task.done || task.routineId || task.carriedTo) continue;
    const key = `task:${task.date}:${task.title}`;
    if (carried.has(key)) continue;
    carried.add(key);
    // Mark the source so a second reconcile (or the next day) cannot create
    // another copy of the same unfinished task.
    task.carriedTo = today;
    const { carriedTo: _carriedTo, ...rest } = task;
    next.push({
      ...rest,
      id: newId(),
      date: today,
      carriedFrom: task.carriedFrom ?? task.date,
    });
  }

  return next;
}

export interface DaySummary {
  today: Task[];
  carried: Task[];
  done: Task[];
  remaining: number;
}

/** `HH:mm` in 24h form, or null for anything malformed. */
export function normalizeClock(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Minutes since midnight, for sorting a timed task into the day. */
export function clockMinutes(value: string | undefined): number | null {
  const clock = normalizeClock(value);
  if (!clock) return null;
  const [hours, minutes] = clock.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

/**
 * Display order: tasks with a time come first in clock order, the rest keep
 * their manual order (then creation order). Done tasks keep their place; the
 * page groups them separately.
 */
export function sortTasks(tasks: Task[]): Task[] {
  return tasks.slice().sort((a, b) => {
    const at = clockMinutes(a.time);
    const bt = clockMinutes(b.time);
    if (at != null && bt != null && at !== bt) return at - bt;
    if (at != null && bt == null) return -1;
    if (at == null && bt != null) return 1;
    const ao = a.order ?? Number.MAX_SAFE_INTEGER;
    const bo = b.order ?? Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return a.createdAt - b.createdAt;
  });
}

export function summarizeDay(tasks: Task[], today: string): DaySummary {
  const current = sortTasks(tasks.filter((task) => task.date === today));
  const done = current.filter((task) => task.done);
  return {
    today: current.filter((task) => !task.done && !task.carriedFrom),
    carried: current.filter((task) => !task.done && task.carriedFrom),
    done,
    remaining: current.length - done.length,
  };
}

/** Keeps finished days for the archive but caps storage at 90 days. */
export function pruneOldTasks(tasks: Task[], today: string, days = 90): Task[] {
  const cutoff = addDays(today, -days);
  return tasks.filter((task) => task.date >= cutoff || (!task.done && !task.carriedTo));
}
