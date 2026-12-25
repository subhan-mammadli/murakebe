import { useSyncExternalStore } from 'react';

import { readStored } from '@/lib/storage';
import {
  addDays,
  clockMinutes,
  dateKey,
  isValidDateKey,
  normalizeClock,
  normalizeInterval,
  pruneOldTasks,
  type Routine,
  type RoutineSchedule,
  reconcileTasks,
  sortTasks,
  summarizeDay,
  type Task,
} from '@/lib/tasks-core';

/**
 * Today's tasks and routines, stored only on this device. Nothing here is sent
 * to the server or the telemetry counter. Day rollover is reconciled whenever
 * the page opens, the window regains focus, or a minute passes across midnight.
 */

const STORAGE_KEY = 'murakebe-tasks';
const MAX_TASKS = 2000;
const MAX_ROUTINES = 100;
const MAX_TITLE = 160;
const MAX_NOTE = 2000;

interface Stored {
  version: 1;
  tasks: Task[];
  routines: Routine[];
}

const EMPTY: Stored = { version: 1, tasks: [], routines: [] };

let cache: Stored | null = null;
const listeners = new Set<() => void>();

function newId(): string {
  try {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // Fall through.
  }
  const bytes = new Uint8Array(12);
  try {
    crypto.getRandomValues(bytes);
  } catch {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function cleanText(value: unknown, limit: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, limit);
}

function isSchedule(value: unknown): value is RoutineSchedule {
  if (value == null || typeof value !== 'object') return false;
  const schedule = value as {
    kind?: unknown;
    days?: unknown;
    every?: unknown;
    startDate?: unknown;
  };
  if (schedule.kind === 'daily') return true;
  if (schedule.kind === 'weekdays') {
    return (
      Array.isArray(schedule.days) &&
      schedule.days.every((day) => typeof day === 'number' && day >= 0 && day <= 6)
    );
  }
  if (schedule.kind === 'interval') {
    return (
      typeof schedule.every === 'number' &&
      Number.isFinite(schedule.every) &&
      schedule.every >= 1 &&
      isValidDateKey(schedule.startDate)
    );
  }
  return false;
}

function isTask(value: unknown): value is Task {
  if (value == null || typeof value !== 'object') return false;
  const task = value as Partial<Task>;
  return (
    typeof task.id === 'string' &&
    task.id.length > 0 &&
    typeof task.title === 'string' &&
    task.title.trim().length > 0 &&
    isValidDateKey(task.date) &&
    typeof task.done === 'boolean' &&
    typeof task.createdAt === 'number' &&
    (task.time === undefined || normalizeClock(task.time) !== null) &&
    (task.order === undefined || typeof task.order === 'number')
  );
}

function isRoutine(value: unknown): value is Routine {
  if (value == null || typeof value !== 'object') return false;
  const routine = value as Partial<Routine>;
  return (
    typeof routine.id === 'string' &&
    routine.id.length > 0 &&
    typeof routine.title === 'string' &&
    routine.title.trim().length > 0 &&
    typeof routine.startDate === 'string' &&
    isValidDateKey(routine.startDate) &&
    typeof routine.active === 'boolean' &&
    typeof routine.createdAt === 'number' &&
    isSchedule(routine.schedule)
  );
}

function read(): Stored {
  if (typeof localStorage === 'undefined') return EMPTY;
  try {
    const raw = readStored(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (parsed == null || typeof parsed !== 'object') return EMPTY;
    const value = parsed as { tasks?: unknown; routines?: unknown };
    return {
      version: 1,
      tasks: Array.isArray(value.tasks) ? value.tasks.filter(isTask).slice(0, MAX_TASKS) : [],
      routines: Array.isArray(value.routines)
        ? value.routines.filter(isRoutine).slice(0, MAX_ROUTINES)
        : [],
    };
  } catch {
    return EMPTY;
  }
}

function snapshot(): Stored {
  cache ??= read();
  return cache;
}

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function persist(next: Stored): void {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // The list still works for this session if storage is full.
  }
  emit();
}

export function useTasks(): Stored {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

/** Generates today's routine instances and carries yesterday's open tasks. */
export function ensureToday(): void {
  const state = snapshot();
  const today = dateKey();
  const tasks = pruneOldTasks(
    reconcileTasks({
      tasks: state.tasks,
      routines: state.routines,
      today,
      now: Date.now(),
      newId,
    }),
    today,
  );
  // Compare full content, not just ids: carrying also stamps `carriedTo` on
  // the source task.
  if (JSON.stringify(tasks) === JSON.stringify(state.tasks)) return;
  persist({ ...state, tasks: tasks.slice(-MAX_TASKS) });
}

export function useDaySummary() {
  const state = useTasks();
  return summarizeDay(state.tasks, dateKey());
}

export function addTask(title: string, note?: string, time?: string): void {
  const cleanTitle = cleanText(title, MAX_TITLE);
  if (!cleanTitle) return;
  const cleanNote = cleanText(note, MAX_NOTE);
  const clock = normalizeClock(time);
  const state = snapshot();
  const today = state.tasks.filter((task) => task.date === dateKey());
  const order = today.reduce((max, task) => Math.max(max, task.order ?? 0), 0) + 1;
  persist({
    ...state,
    tasks: [
      ...state.tasks,
      {
        id: newId(),
        title: cleanTitle,
        ...(cleanNote ? { note: cleanNote } : {}),
        ...(clock ? { time: clock } : {}),
        date: dateKey(),
        done: false,
        createdAt: Date.now(),
        order,
      },
    ].slice(-MAX_TASKS),
  });
}

/** Set or clear a task's time; `undefined` removes it. */
export function setTaskTime(id: string, time?: string): void {
  const clock = normalizeClock(time);
  const state = snapshot();
  persist({
    ...state,
    tasks: state.tasks.map((task) => {
      if (task.id !== id) return task;
      if (clock) return { ...task, time: clock };
      const { time: _time, ...rest } = task;
      return rest;
    }),
  });
}

/** Edit a task's title, note and optional time in place. */
export function updateTask(
  id: string,
  patch: { title: string; note?: string; time?: string },
): void {
  const cleanTitle = cleanText(patch.title, MAX_TITLE);
  if (!cleanTitle) return;
  const cleanNote = cleanText(patch.note, MAX_NOTE);
  const clock = normalizeClock(patch.time);
  const state = snapshot();
  persist({
    ...state,
    tasks: state.tasks.map((task) => {
      if (task.id !== id) return task;
      const { note: _note, time: _time, ...rest } = task;
      return {
        ...rest,
        title: cleanTitle,
        ...(cleanNote ? { note: cleanNote } : {}),
        ...(clock ? { time: clock } : {}),
      };
    }),
  });
}

/**
 * Move a task one place up or down inside its visible manual group:
 * open untimed tasks of today (carried tasks move within the carried group,
 * plain tasks within the open group). Timed tasks follow the clock instead.
 */
export function moveTask(id: string, direction: 'up' | 'down'): void {
  const state = snapshot();
  const today = dateKey();
  const target = state.tasks.find((task) => task.id === id);
  if (!target || target.date !== today || target.done || target.time) return;
  const carried = Boolean(target.carriedFrom);
  const group = sortTasks(
    state.tasks.filter(
      (task) =>
        task.date === today && !task.done && !task.time && Boolean(task.carriedFrom) === carried,
    ),
  );
  const index = group.findIndex((task) => task.id === id);
  const next = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || next < 0 || next >= group.length) return;
  const [moved] = group.splice(index, 1);
  if (!moved) return;
  group.splice(next, 0, moved);
  const orderById = new Map(group.map((task, position) => [task.id, position + 1]));
  persist({
    ...state,
    tasks: state.tasks.map((task) => {
      const order = orderById.get(task.id);
      return order == null ? task : { ...task, order };
    }),
  });
}

export function toggleTask(id: string, done?: boolean): void {
  const state = snapshot();
  persist({
    ...state,
    tasks: state.tasks.map((task): Task => {
      if (task.id !== id) return task;
      const nextDone = done ?? !task.done;
      if (nextDone) return { ...task, done: true, completedAt: Date.now() };
      const { completedAt: _completedAt, ...rest } = task;
      return { ...rest, done: false };
    }),
  });
}

/** Remove a task and return it so the page can offer a quiet undo. */
export function removeTask(id: string): Task | null {
  const state = snapshot();
  const removed = state.tasks.find((task) => task.id === id) ?? null;
  if (!removed) return null;
  persist({ ...state, tasks: state.tasks.filter((task) => task.id !== id) });
  return removed;
}

/** Put a removed task back in place (undo). */
export function restoreTask(task: Task): void {
  const state = snapshot();
  if (state.tasks.some((item) => item.id === task.id)) return;
  persist({ ...state, tasks: [...state.tasks, task].slice(-MAX_TASKS) });
}

export interface RoutineInput {
  title: string;
  note?: string;
  schedule: RoutineSchedule;
}

export function addRoutine(input: RoutineInput): void {
  const title = cleanText(input.title, MAX_TITLE);
  if (!title) return;
  const note = cleanText(input.note, MAX_NOTE);
  const schedule: RoutineSchedule =
    input.schedule.kind === 'interval'
      ? { ...input.schedule, every: normalizeInterval(input.schedule.every) }
      : input.schedule;
  const state = snapshot();
  persist({
    ...state,
    routines: [
      ...state.routines,
      {
        id: newId(),
        title,
        ...(note ? { note } : {}),
        schedule,
        startDate: dateKey(),
        active: true,
        createdAt: Date.now(),
      },
    ].slice(-MAX_ROUTINES),
  });
  ensureToday();
}

export function toggleRoutine(id: string): void {
  const state = snapshot();
  persist({
    ...state,
    routines: state.routines.map((routine) =>
      routine.id === id ? { ...routine, active: !routine.active } : routine,
    ),
  });
}

/** Remove a routine and return it so the page can offer a quiet undo. */
export function removeRoutine(id: string): Routine | null {
  const state = snapshot();
  const removed = state.routines.find((routine) => routine.id === id) ?? null;
  if (!removed) return null;
  persist({ ...state, routines: state.routines.filter((routine) => routine.id !== id) });
  return removed;
}

/** Put a removed routine back and generate today's instance again if due. */
export function restoreRoutine(routine: Routine): void {
  const state = snapshot();
  if (state.routines.some((item) => item.id === routine.id)) return;
  persist({ ...state, routines: [...state.routines, routine].slice(-MAX_ROUTINES) });
  ensureToday();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    cache = read();
    emit();
  });
}

export function tasksFor(date: string): Task[] {
  return sortTasks(snapshot().tasks.filter((task) => task.date === date));
}

export function pastTaskDates(today = dateKey()): string[] {
  const dates = new Set<string>();
  for (const task of snapshot().tasks) {
    if (task.date < today) dates.add(task.date);
  }
  return [...dates].sort((a, b) => b.localeCompare(a)).slice(0, 30);
}

export function yesterday(): string {
  return addDays(dateKey(), -1);
}

/** Scheduled tasks for today that are still open, in clock order. */
export function upcomingToday(tasks: Task[], now: Date = new Date()): Task[] {
  const minutes = now.getHours() * 60 + now.getMinutes();
  return sortTasks(tasks)
    .filter((task) => {
      if (task.done) return false;
      const at = clockMinutes(task.time);
      return at != null && at >= minutes;
    })
    .slice(0, 5);
}
