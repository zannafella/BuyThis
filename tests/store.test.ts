import assert from 'node:assert/strict';
import { test } from 'node:test';

const memory = new Map<string, string>();
Object.assign(globalThis, { window: { setInterval: () => 0 }, localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) } });
const { clearSlot, getState, replaceState, sanitize, snooze, upcomingReminders } = await import('../src/store.ts');
const { dateKey } = await import('../src/engine/dates.ts');

test('a snoozed reminder goes away when its meal does', () => {
  const date = dateKey(new Date());
  replaceState({ ...getState(), plan: { [date]: { dinner: { kind: 'recipe', id: 'naan-pizza' } } } });
  const title = 'Snoozed pizza';
  snooze({ title, body: '', recipeId: 'naan-pizza', date, meal: 'dinner' });
  assert.equal(upcomingReminders().filter((r) => r.title === title).length, 1);
  clearSlot(date, 'dinner');
  assert.equal(upcomingReminders().filter((r) => r.title === title).length, 0);
});

test('data saved before a setting existed gets its default', () => {
  assert.deepEqual(sanitize({ introDone: true, budget: 35 }).output, { title: true, gear: true, packs: true, have: true, total: true });
  assert.equal(sanitize({ output: { have: false } }).output.have, false);
  assert.equal(sanitize({ output: { have: false } }).output.total, true);
});

test('Pick for Me leaves jokes alone, also ones newer than the save, unless allowed', () => {
  assert.deepEqual(sanitize({ blocked: { bloop: false, meatloaf: true } }).blocked, { bloop: false, meatloaf: true, 'hot-choco-best-edition': true, 'hot-spaghetti': true });
  assert.equal(sanitize(null).blocked.bloop, true);
});
