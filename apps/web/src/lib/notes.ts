import { useSyncExternalStore } from 'react';

import { readStored } from '@/lib/storage';

/**
 * A private daily journal, stored only on this device. One entry per day is
 * enough for a "what did I do / what should I remember" note; saving replaces
 * today's text. Nothing is uploaded and nothing enters telemetry.
 */

export interface Note {
  date: string;
  text: string;
  updatedAt: number;
}

const STORAGE_KEY = 'murakebe-notes';
const MAX_NOTES = 400;
const MAX_TEXT = 20_000;

let cache: Note[] | null = null;
const listeners = new Set<() => void>();

function isValid(value: unknown): value is Note {
  if (value == null || typeof value !== 'object') return false;
  const note = value as Partial<Note>;
  return (
    typeof note.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(note.date) &&
    typeof note.text === 'string' &&
    typeof note.updatedAt === 'number'
  );
}

function read(): Note[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = readStored(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValid).slice(-MAX_NOTES);
  } catch {
    return [];
  }
}

function snapshot(): Note[] {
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

function persist(next: Note[]): void {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // The note still applies for this session if storage is full.
  }
  emit();
}

export function useNotes(): Note[] {
  return useSyncExternalStore(subscribe, snapshot, () => []);
}

export function noteFor(notes: readonly Note[], date: string): Note | null {
  return notes.find((note) => note.date === date) ?? null;
}

/** Save today's note; an empty text removes the entry. */
export function saveNote(date: string, text: string): void {
  const clean = text.slice(0, MAX_TEXT);
  const rest = snapshot().filter((note) => note.date !== date);
  if (clean.trim().length === 0) {
    persist(rest);
    return;
  }
  persist([...rest, { date, text: clean, updatedAt: Date.now() }].slice(-MAX_NOTES));
}

export function removeNote(date: string): void {
  persist(snapshot().filter((note) => note.date !== date));
}
