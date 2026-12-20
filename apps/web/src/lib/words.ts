import { useSyncExternalStore } from 'react';

import { readStored } from '@/lib/storage';
import { dateKey } from '@/lib/tasks-core';

/**
 * A small personal dictionary: a word, its meaning and an optional example.
 * Everything stays on this device; there is no account and no sync. A word
 * enters the review list on the day it is added and leaves it when reviewed.
 */

export interface Word {
  id: string;
  term: string;
  meaning: string;
  example?: string;
  addedOn: string;
  addedAt: number;
  reviewedAt?: number;
}

export const WORD_LIMIT = 2000;
export const REVIEW_LIMIT = 8;

const STORAGE_KEY = 'murakebe-words';
let cache: Word[] | null = null;
const listeners = new Set<() => void>();

function newId(): string {
  try {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // Fall through.
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isValid(value: unknown): value is Word {
  if (value == null || typeof value !== 'object') return false;
  const word = value as Partial<Word>;
  return (
    typeof word.id === 'string' &&
    word.id.length > 0 &&
    typeof word.term === 'string' &&
    word.term.trim().length > 0 &&
    typeof word.meaning === 'string' &&
    word.meaning.trim().length > 0 &&
    typeof word.addedOn === 'string' &&
    typeof word.addedAt === 'number'
  );
}

function read(): Word[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = readStored(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValid).slice(-WORD_LIMIT);
  } catch {
    return [];
  }
}

function snapshot(): Word[] {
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

function persist(next: Word[]): void {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // The list still works for this session if storage is full.
  }
  emit();
}

export function useWords(): Word[] {
  return useSyncExternalStore(subscribe, snapshot, () => []);
}

/** Unreviewed words, newest first, capped so the list stays inviting. */
export function useWordReview(): Word[] {
  const words = useWords();
  return words
    .filter((word) => !word.reviewedAt)
    .sort((a, b) => b.addedAt - a.addedAt)
    .slice(0, REVIEW_LIMIT);
}

export function addWord(term: string, meaning: string, example?: string): void {
  const cleanTerm = term.trim().slice(0, 120);
  const cleanMeaning = meaning.trim().slice(0, 240);
  if (!cleanTerm || !cleanMeaning) return;
  const cleanExample = example?.trim().slice(0, 400);
  const existing = snapshot();
  if (
    existing.some((word) => word.term.toLocaleLowerCase('tr') === cleanTerm.toLocaleLowerCase('tr'))
  ) {
    return;
  }
  persist(
    [
      ...existing,
      {
        id: newId(),
        term: cleanTerm,
        meaning: cleanMeaning,
        ...(cleanExample ? { example: cleanExample } : {}),
        addedOn: dateKey(),
        addedAt: Date.now(),
      },
    ].slice(-WORD_LIMIT),
  );
}

export function reviewWord(id: string): void {
  persist(snapshot().map((word) => (word.id === id ? { ...word, reviewedAt: Date.now() } : word)));
}

export function removeWord(id: string): void {
  persist(snapshot().filter((word) => word.id !== id));
}
