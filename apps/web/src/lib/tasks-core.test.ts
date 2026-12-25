import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addDays,
  clockMinutes,
  dateKey,
  daysBetween,
  MAX_ROUTINE_INTERVAL,
  normalizeClock,
  normalizeInterval,
  pruneOldTasks,
  type Routine,
  reconcileTasks,
  routineDueOn,
  sortTasks,
  summarizeDay,
  type Task,
  weekday,
} from './tasks-core';

const routine = (overrides: Partial<Routine>): Routine => ({
  id: 'r1',
  title: 'Su iç',
  schedule: { kind: 'daily' },
  startDate: '2026-12-01',
  active: true,
  createdAt: 0,
  ...overrides,
});

const task = (overrides: Partial<Task>): Task => ({
  id: Math.random().toString(36),
  title: 'Görev',
  date: '2026-12-19',
  done: false,
  createdAt: 0,
  ...overrides,
});

test('date helpers use local calendar days', () => {
  assert.equal(dateKey(new Date(2026, 11, 19, 23, 59).getTime()), '2026-12-19');
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(addDays('2024-02-28', 1), '2024-02-29');
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(weekday('2026-12-19'), 6);
});

test('routine schedules match their days', () => {
  const daily = routine({});
  assert.equal(routineDueOn(daily, '2026-12-19'), true);
  assert.equal(routineDueOn({ ...daily, active: false }, '2026-12-19'), false);
  assert.equal(routineDueOn(daily, '2026-11-30'), false);

  const weekdays = routine({ schedule: { kind: 'weekdays', days: [1, 3, 5] } });
  assert.equal(routineDueOn(weekdays, '2026-12-18'), true); // Friday
  assert.equal(routineDueOn(weekdays, '2026-12-19'), false); // Saturday

  const interval = routine({ schedule: { kind: 'interval', every: 3, startDate: '2026-12-01' } });
  assert.equal(routineDueOn(interval, '2026-12-01'), true);
  assert.equal(routineDueOn(interval, '2026-12-04'), true);
  assert.equal(routineDueOn(interval, '2026-12-05'), false);
});

test('reconcile creates routine instances once per day', () => {
  let counter = 0;
  const newId = () => `id-${++counter}`;
  const routines = [routine({})];
  const first = reconcileTasks({
    tasks: [],
    routines,
    today: '2026-12-19',
    now: 1000,
    newId,
  });
  assert.equal(first.length, 1);
  assert.equal(first[0]?.routineId, 'r1');
  assert.equal(first[0]?.date, '2026-12-19');

  const second = reconcileTasks({
    tasks: first,
    routines,
    today: '2026-12-19',
    now: 2000,
    newId,
  });
  assert.equal(second.length, 1);
});

test('reconcile carries unfinished one-off tasks without duplicating', () => {
  let counter = 0;
  const newId = () => `id-${++counter}`;
  const unfinished = task({ id: 'old', date: '2026-12-18' });
  const done = task({ id: 'done', date: '2026-12-18', done: true });

  const first = reconcileTasks({
    tasks: [unfinished, done],
    routines: [],
    today: '2026-12-19',
    now: 1000,
    newId,
  });
  const carried = first.filter((entry) => entry.date === '2026-12-19');
  assert.equal(carried.length, 1);
  assert.equal(carried[0]?.carriedFrom, '2026-12-18');

  const second = reconcileTasks({
    tasks: first,
    routines: [],
    today: '2026-12-19',
    now: 2000,
    newId,
  });
  assert.equal(second.filter((entry) => entry.date === '2026-12-19').length, 1);

  // The next day must carry it once, not clone the already carried copy too.
  const third = reconcileTasks({
    tasks: second,
    routines: [],
    today: '2026-12-20',
    now: 3000,
    newId,
  });
  assert.equal(third.filter((entry) => entry.date === '2026-12-20').length, 1);
  assert.equal(third.filter((entry) => entry.date === '2026-12-19').length, 1);
});

test('summary splits open, carried and done', () => {
  const tasks = [
    task({ id: 'a', date: '2026-12-19' }),
    task({ id: 'b', date: '2026-12-19', carriedFrom: '2026-12-18' }),
    task({ id: 'c', date: '2026-12-19', done: true }),
    task({ id: 'd', date: '2026-12-18' }),
  ];
  const summary = summarizeDay(tasks, '2026-12-19');
  assert.equal(summary.today.length, 1);
  assert.equal(summary.carried.length, 1);
  assert.equal(summary.done.length, 1);
  assert.equal(summary.remaining, 2);
});

test('pruning drops old finished tasks but keeps open ones', () => {
  const tasks = [
    task({ id: 'old-done', date: '2026-01-01', done: true }),
    task({ id: 'old-open', date: '2026-01-01' }),
    task({ id: 'new', date: '2026-12-19' }),
  ];
  const pruned = pruneOldTasks(tasks, '2026-12-19');
  assert.deepEqual(
    pruned.map((entry) => entry.id),
    ['old-open', 'new'],
  );
});

test('normalizes clocks and orders timed tasks first', () => {
  assert.equal(normalizeClock('9:5'), null);
  assert.equal(normalizeClock('9:05'), '09:05');
  assert.equal(normalizeClock('23:59'), '23:59');
  assert.equal(normalizeClock('24:00'), null);
  assert.equal(normalizeClock('abc'), null);
  assert.equal(clockMinutes('09:30'), 570);

  const sorted = sortTasks([
    task({ id: 'c', order: 1 }),
    task({ id: 'b', time: '14:00', order: 2 }),
    task({ id: 'a', time: '08:30', order: 3 }),
    task({ id: 'd', order: 0 }),
  ]);
  assert.deepEqual(
    sorted.map((entry) => entry.id),
    ['a', 'b', 'd', 'c'],
  );
});

test('a summary keeps timed tasks in clock order', () => {
  const summary = summarizeDay(
    [
      task({ id: 'late', date: '2026-12-19', time: '18:00' }),
      task({ id: 'early', date: '2026-12-19', time: '07:00' }),
      task({ id: 'free', date: '2026-12-19' }),
    ],
    '2026-12-19',
  );
  assert.deepEqual(
    summary.today.map((entry) => entry.id),
    ['early', 'late', 'free'],
  );
});

test('routine interval is clamped to a sane range', () => {
  assert.equal(normalizeInterval(Number.NaN), 1);
  assert.equal(normalizeInterval(0), 1);
  assert.equal(normalizeInterval(-5), 1);
  assert.equal(normalizeInterval(2.9), 2);
  assert.equal(normalizeInterval(999), MAX_ROUTINE_INTERVAL);

  const interval = routine({ schedule: { kind: 'interval', every: 0, startDate: '2026-12-01' } });
  assert.equal(routineDueOn(interval, '2026-12-02'), true);
});
