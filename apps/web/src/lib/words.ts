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

/** Arabic script blocks: basic, supplement, extended, presentation forms. */
export const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function isArabicText(value: string): boolean {
  return ARABIC_SCRIPT.test(value);
}

/**
 * Fold text for search and duplicate checks: Turkish case folding, Arabic
 * harakat/tatweel removal, alef/yeh/teh-marbuta variants and whitespace.
 */
export function normalizeWordText(value: string): string {
  return value
    .replace(/[\u0640]/g, '')
    .toLocaleLowerCase('tr')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

export type AddWordResult =
  { ok: true; word: Word } | { ok: false; reason: 'invalid' | 'duplicate' | 'full' };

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

/** Unreviewed words, oldest first so nothing sits in review forever. */
export function useWordReview(): Word[] {
  const words = useWords();
  return words
    .filter((word) => !word.reviewedAt)
    .sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id));
}

export function addWord(term: string, meaning: string, example?: string): AddWordResult {
  const cleanTerm = term.trim().slice(0, 120);
  const cleanMeaning = meaning.trim().slice(0, 240);
  const folded = normalizeWordText(cleanTerm);
  if (!cleanTerm || !cleanMeaning || !folded) return { ok: false, reason: 'invalid' };
  const cleanExample = example?.trim().slice(0, 400);
  const existing = snapshot();
  if (existing.some((word) => normalizeWordText(word.term) === folded)) {
    return { ok: false, reason: 'duplicate' };
  }
  if (existing.length >= WORD_LIMIT) return { ok: false, reason: 'full' };
  const word: Word = {
    id: newId(),
    term: cleanTerm,
    meaning: cleanMeaning,
    ...(cleanExample ? { example: cleanExample } : {}),
    addedOn: dateKey(),
    addedAt: Date.now(),
  };
  persist([...existing, word]);
  return { ok: true, word };
}

export function reviewWord(id: string): void {
  persist(snapshot().map((word) => (word.id === id ? { ...word, reviewedAt: Date.now() } : word)));
}

/** Take a word out of the reviewed state again (undo). */
export function unreviewWord(id: string): void {
  persist(
    snapshot().map((word) => {
      if (word.id !== id) return word;
      const { reviewedAt: _reviewedAt, ...rest } = word;
      return rest;
    }),
  );
}

/** Remove a word and return it so the page can offer a quiet undo. */
export function removeWord(id: string): Word | null {
  const state = snapshot();
  const removed = state.find((word) => word.id === id) ?? null;
  if (!removed) return null;
  persist(state.filter((word) => word.id !== id));
  return removed;
}

/** Restore a removed word with its original review state. */
export function restoreWord(word: Word): void {
  const state = snapshot();
  if (state.some((item) => item.id === word.id)) return;
  if (state.length >= WORD_LIMIT) return;
  persist([...state, word]);
}
