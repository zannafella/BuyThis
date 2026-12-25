import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES } from '../src/engine/catalog.ts';
import { clockOf, dateKey, nightsBefore, rangeLabel, weekStart } from '../src/engine/dates.ts';
import { listText, remindersToIcs } from '../src/engine/exports.ts';
import { buildGroceryList } from '../src/engine/grocery.ts';
import { filterRecipes, NO_FILTERS, pickRecipe, pickWeight } from '../src/engine/pick.ts';
import { CUISINES } from '../src/engine/types.ts';
import { cooksOf, plannedMeals, recentRecipes, repeatLastWeek, setSlot, swapSlots, visibleDays } from '../src/engine/plan.ts';
import { buildReminders } from '../src/engine/reminders.ts';
import type { ReminderSettings } from '../src/engine/reminders.ts';
import type { Meal, Plan } from '../src/engine/types.ts';

const R = (id: string, servings?: number) => ({ kind: 'recipe' as const, id, ...(servings ? { servings } : {}) });
const thu = new Date(2026, 11, 24, 15, 0); // Thursday, December 24
const settings: ReminderSettings = { times: { breakfast: 450, lunch: 750, dinner: 1110 }, cook: true, buffer: 10, advance: true, nip: false, shop: { on: false, weekday: 0, time: 600 } };

test('visible days', () => {
  assert.deepEqual(visibleDays('rest', [], 1, thu), ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
  assert.equal(visibleDays('next', [], 1, thu)[0], '2026-12-28');
  assert.equal(visibleDays('next', [], 1, thu).length, 7);
  assert.equal(visibleDays('next', [], 0, thu)[0], '2026-12-27');
  assert.deepEqual(visibleDays('custom', ['2026-12-30', '2026-12-01', '2026-12-25'], 1, thu), ['2026-12-25', '2026-12-30']);
  assert.equal(weekStart('2027-01-01', 1), '2026-12-28');
  assert.equal(rangeLabel(visibleDays('next', [], 1, thu)), 'Dec 28 – Jan 3');
});

test('a week across the clock change still has 7 different days', () => {
  assert.equal(new Set(visibleDays('next', [], 1, new Date(2026, 9, 28))).size, 7);
  assert.equal(new Set(visibleDays('next', [], 1, new Date(2027, 2, 9))).size, 7);
});

test('leftovers bump the recipe before them', () => {
  const plan: Plan = { '2026-12-28': { dinner: R('beef-chili') }, '2026-12-29': { lunch: { kind: 'leftovers' }, dinner: { kind: 'out' } } };
  const p = plannedMeals(plan, ['2026-12-28', '2026-12-29'], ['lunch', 'dinner'], 4);
  assert.deepEqual(cooksOf(p), [{ recipeId: 'beef-chili', servings: 8 }]);
  assert.equal(p[1].from, p[0]);
  // Lunch switched off: nothing to stretch for.
  assert.equal(cooksOf(plannedMeals(plan, ['2026-12-28', '2026-12-29'], ['dinner'], 4))[0].servings, 4);
});

test('slot servings override the default', () => {
  assert.equal(cooksOf(plannedMeals({ a: { dinner: R('beef-chili', 2) } }, ['a'], ['dinner'], 4))[0].servings, 2);
});

test('swap, clear and repeat last week', () => {
  let plan: Plan = { '2026-12-21': { dinner: R('beef-chili') }, '2026-12-22': { dinner: R('meatloaf') } };
  plan = swapSlots(plan, 'dinner', '2026-12-21', '2026-12-23');
  assert.deepEqual(Object.keys(plan).sort(), ['2026-12-22', '2026-12-23']);
  const again = repeatLastWeek(setSlot(plan, '2026-12-29', 'dinner', { kind: 'out' }), visibleDays('next', [], 1, thu), ['dinner']);
  assert.equal(again.count, 1);
  assert.deepEqual(again.plan['2026-12-30'].dinner, R('beef-chili'));
  assert.deepEqual(again.plan['2026-12-29'].dinner, { kind: 'out' });
});

const remind = (plan: Plan, s = settings, now = thu) => buildReminders(plannedMeals(plan, Object.keys(plan).sort(), ['breakfast', 'lunch', 'dinner'], 4), [], s, now);

test("reminders count back from dinner: the doc's own example", () => {
  const cook = remind({ '2026-12-28': { dinner: R('chicken-parmesan') } }).find((r) => r.kind === 'cook')!;
  assert.equal(clockOf(cook.at), '5:25 PM');
  assert.equal(dateKey(cook.at), '2026-12-28');
});

test('thaw is the night before, marinade is hours before', () => {
  const r = remind({ '2026-12-28': { dinner: R('chicken-tikka') } });
  assert.deepEqual(r.map((x) => [x.kind, dateKey(x.at), clockOf(x.at)]), [
    ['advance', '2026-12-27', '8:00 PM'], ['advance', '2026-12-28', '3:35 PM'], ['cook', '2026-12-28', '5:35 PM'],
  ]);
});

test('reminders in the past are dropped, ids are stable, positive and unique', () => {
  const plan: Plan = { '2026-12-24': { lunch: R('blts'), dinner: R('beef-chili') }, '2026-12-25': { dinner: R('meatloaf') } };
  const a = remind(plan), b = remind(plan);
  assert.ok(a.every((r) => r.at > thu && r.recipeId !== 'blts'));
  assert.deepEqual(a.map((r) => r.id), b.map((r) => r.id));
  assert.equal(new Set(a.map((r) => r.id)).size, a.length);
  assert.ok(a.every((r) => r.id > 0 && r.id < 2 ** 31));
});

test('Bloop does not break anything', () => {
  const r = remind({ '2026-12-28': { dinner: R('bloop') } });
  assert.equal(r.length, 1);
  assert.ok(!Number.isNaN(r[0].at.getTime()));
});

test('shopping and NIP reminders', () => {
  const r = buildReminders([], ['2026-12-28'], { ...settings, nip: true, shop: { on: true, weekday: 0, time: 600 } }, thu);
  assert.equal(r.filter((x) => x.kind === 'shop').length, 5);
  assert.equal(dateKey(r[0].at), '2026-12-27');
  assert.equal(r.find((x) => x.kind === 'nip')!.at.getHours(), 15);
});

test('pick for me: respects blacklist, this week and the last two weeks', () => {
  const pool = filterRecipes('dinner', NO_FILTERS, 4);
  const recent = recentRecipes({ '2026-12-20': { dinner: R('meatloaf') }, '2026-12-01': { dinner: R('lasagna') } }, '2026-12-28');
  assert.deepEqual([...recent], ['meatloaf']);
  for (let i = 0; i < 300; i++) {
    const r = pickRecipe(pool, { blocked: { bloop: true }, used: new Set(['beef-chili']), recent, cooks: [] })!;
    assert.ok(!['bloop', 'beef-chili', 'meatloaf'].includes(r.id));
  }
  assert.equal(pickRecipe([], { blocked: {}, used: new Set(), recent, cooks: [] }), null);
});

test('pick for me prefers recipes that use up what is left over', () => {
  const cooks = [{ recipeId: 'fish-tacos', servings: 4 }]; // half a bag of slaw and 18 corn tortillas left
  const w = (id: string) => pickWeight(RECIPES.find((r) => r.id === id)!, cooks);
  assert.ok(w('cauliflower-tacos') > w('mushroom-risotto'));
});

test('filters and search', () => {
  assert.ok(filterRecipes('dinner', { ...NO_FILTERS, time: 30 }, 4).every((r) => r.prepMinutes! + r.cookMinutes! <= 30));
  assert.ok(filterRecipes('dinner', { ...NO_FILTERS, query: 'jalapeno' }, 4).some((r) => r.id === 'loaded-nachos'));
  assert.ok(filterRecipes('dinner', { ...NO_FILTERS, tag: 'vegetarian' }, 4).length >= 10);
  const cheap = filterRecipes('dinner', { ...NO_FILTERS, sort: 'time' }, 4);
  assert.equal(cheap.at(-1)!.id, 'bloop');
});

test('exports', () => {
  const list = buildGroceryList([{ recipeId: 'hamburgers', servings: 4 }], { pantry: { 'salt-pepper': true }, owned: {} });
  const md = listText(list, [{ id: 1, name: 'Toilet paper', price: 6, done: null }], ['2026-12-28'], (id) => id === 'tomato', 'p', 'Total', true);
  assert.match(md, /^# BuyThis grocery list \(Mon Dec 28\)/);
  assert.match(md, /- \[x\] Tomatoes: 1\n/);
  assert.match(md, /- \[ \] Toilet paper \(\$6\)/);
  assert.match(md, /## Check you have\n- Salt & pepper: to taste/);
  const bare = listText(list, [], ['2026-12-28'], () => false, 'p', 'Total', false, { title: false, gear: false, packs: false, have: false, total: false });
  assert.doesNotMatch(bare, /BuyThis|CHECK YOU HAVE|MISSING|\(buy |Total/);
  assert.match(bare, /^[A-Z]/);
  assert.match(bare, /\[ \] Tomatoes: 1\n/);
  const ics = remindersToIcs(remind({ '2026-12-28': { dinner: R('beef-chili') } }), thu);
  assert.equal(ics.match(/BEGIN:VEVENT/g)!.length, 2);
  assert.match(ics, /DTSTART:20261228T165000\r\n/);
  assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
  const _: Meal = 'dinner';
});

test('recipes can be narrowed to a cuisine and sorted by it', () => {
  const mexican = filterRecipes('dinner', { ...NO_FILTERS, cuisine: 'mexican' }, 4);
  assert.ok(mexican.length >= 5 && mexican.every((r) => r.cuisine === 'mexican'));
  const comfort = filterRecipes('dinner', { ...NO_FILTERS, cuisine: 'american', tag: 'comfort' }, 4);
  assert.ok(comfort.length >= 3 && comfort.every((r) => r.tags.includes('comfort')));
  const order = filterRecipes('dinner', { ...NO_FILTERS, sort: 'cuisine' }, 4).map((r) => CUISINES.indexOf(r.cuisine));
  assert.ok(order.every((n) => n >= 0));
  assert.deepEqual(order, order.toSorted((a, b) => a - b));
  assert.ok(filterRecipes('dinner', { ...NO_FILTERS, query: 'asian' }, 4).some((r) => r.cuisine === 'thai'));
});

test('a marinade the night before gets its thaw the night before that', () => {
  const list = remind({ '2026-12-30': { breakfast: R('tapsilog') } }).filter((r) => r.kind === 'advance');
  assert.deepEqual(list.map((r) => [dateKey(r.at), clockOf(r.at), r.title.split(' ')[0]]), [['2026-12-28', '8:00 PM', 'Move'], ['2026-12-29', '8:00 PM', 'Slice'], ['2026-12-29', '8:00 PM', 'Cook']]);
  assert.deepEqual([2, 11, 12, 24, 26, 36, 48].map(nightsBefore), [0, 0, 1, 1, 1, 2, 2]);
});
