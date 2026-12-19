import { useSyncExternalStore } from 'react';

import { readStored } from '@/lib/storage';
import {
  addDays,
  dateKey,
  isValidDateKey,
  pruneOldTasks,
  type Routine,
  type RoutineSchedule,
  reconcileTasks,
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
    typeof task.createdAt === 'number'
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
  const unchanged =
    tasks.length === state.tasks.length &&
    tasks.every((task, index) => task.id === state.tasks[index]?.id);
  if (unchanged && state.tasks.length > 0) return;
  persist({ ...state, tasks: tasks.slice(-MAX_TASKS) });
}

export function useDaySummary() {
  const state = useTasks();
  return summarizeDay(state.tasks, dateKey());
}

export function addTask(title: string, note?: string): void {
  const cleanTitle = cleanText(title, MAX_TITLE);
  if (!cleanTitle) return;
  const cleanNote = cleanText(note, MAX_NOTE);
  const state = snapshot();
  persist({
    ...state,
    tasks: [
      ...state.tasks,
      {
        id: newId(),
        title: cleanTitle,
        ...(cleanNote ? { note: cleanNote } : {}),
        date: dateKey(),
        done: false,
        createdAt: Date.now(),
      },
    ].slice(-MAX_TASKS),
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

export function removeTask(id: string): void {
  const state = snapshot();
  persist({ ...state, tasks: state.tasks.filter((task) => task.id !== id) });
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
  const state = snapshot();
  persist({
    ...state,
    routines: [
      ...state.routines,
      {
        id: newId(),
        title,
        ...(note ? { note } : {}),
        schedule: input.schedule,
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

export function removeRoutine(id: string): void {
  const state = snapshot();
  persist({ ...state, routines: state.routines.filter((routine) => routine.id !== id) });
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    cache = read();
    emit();
  });
}

export function tasksFor(date: string): Task[] {
  return snapshot().tasks.filter((task) => task.date === date);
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
