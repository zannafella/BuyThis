import { useEffect, useReducer } from 'preact/hooks';
import { GEAR, hasRecipe, INGREDIENTS, recipe, RECIPES } from './engine/catalog.ts';
import { addDays, dateKey, DOW, weekday, weekStart } from './engine/dates.ts';
import { FULL_OUTPUT, listText } from './engine/exports.ts';
import type { Extra, ListOutput } from './engine/exports.ts';
import { buildGroceryList, money } from './engine/grocery.ts';
import type { GroceryList } from './engine/grocery.ts';
import type { Filters } from './engine/pick.ts';
import { filterRecipes, needsMissingGear, NO_FILTERS, pickRecipe } from './engine/pick.ts';
import type { Mode, PlannedMeal } from './engine/plan.ts';
import { cooksOf, firstEmpty, plannedMeals, recentRecipes, recipeFits, repeatLastWeek, setSlot, swapSlots, visibleDays } from './engine/plan.ts';
import type { Reminder, ReminderSettings } from './engine/reminders.ts';
import { buildReminders } from './engine/reminders.ts';
import type { Meal, Plan, Slot, UnitSystem } from './engine/types.ts';
import { MEALS, MEAL_LABEL } from './engine/types.ts';
import { scheduleReminders } from './platform.ts';

/** Everything that is saved. */
export interface State {
  introDone: boolean;
  meals: Record<Meal, boolean>;
  servings: number;
  mealTab: Meal;
  plan: Plan;
  /** Picked but not on a day yet. */
  tray: Record<Meal, string[]>;
  mode: Mode;
  /** The week "Next week" meant when it was chosen. Once it starts, the mode becomes "Rest of week". */
  modeWeek: string;
  custom: string[];
  weekStartsOn: 0 | 1;
  /** Per shopping week: ingredient id -> how much was needed when it was ticked. */
  checks: Record<string, Record<string, number>>;
  extras: Extra[];
  nextExtra: number;
  budgetOn: boolean;
  budget: number;
  output: ListOutput;
  pantry: Record<string, boolean>;
  owned: Record<string, boolean>;
  blocked: Record<string, boolean>;
  reminders: ReminderSettings;
  snoozed: { id: number; at: number; title: string; body: string; recipeId?: string; date?: string; meal?: Meal }[];
  units: UnitSystem;
  theme: 'system' | 'light' | 'dark';
}

export function defaults(): State {
  return {
    introDone: false,
    meals: { breakfast: false, lunch: false, dinner: true },
    servings: 4,
    mealTab: 'dinner',
    plan: {},
    tray: { breakfast: [], lunch: [], dinner: [] },
    mode: 'next',
    modeWeek: '',
    custom: [],
    weekStartsOn: 1,
    checks: {},
    extras: [],
    nextExtra: 1,
    budgetOn: true,
    budget: 20,
    output: { ...FULL_OUTPUT },
    pantry: Object.fromEntries(INGREDIENTS.filter((i) => i.stapleDefault).map((i) => [i.id, true])),
    owned: Object.fromEntries(GEAR.filter((g) => g.common).map((g) => [g.id, true])),
    blocked: Object.fromEntries(RECIPES.filter((r) => r.joke).map((r) => [r.id, true])),
    reminders: { times: { breakfast: 450, lunch: 750, dinner: 1080 }, cook: true, buffer: 10, advance: true, nip: false, shop: { on: false, weekday: 6, time: 600 } },
    snoozed: [],
    units: 'us',
    theme: 'system',
  };
}

const KEY = 'buythis.v1';
const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Fills gaps in saved or imported data, and drops anything of the wrong shape. */
export function sanitize(raw: unknown): State {
  const d = defaults();
  if (!isObject(raw)) return d;
  const merge = (def: any, val: any, open: boolean): any => {
    if (Array.isArray(def)) return Array.isArray(val) ? val : def;
    if (isObject(def)) {
      if (!isObject(val)) return def;
      const out: Record<string, unknown> = open ? { ...val } : {};
      if (!open) for (const k of Object.keys(def)) out[k] = merge(def[k], val[k], OPEN.has(k));
      return out;
    }
    return typeof val === typeof def ? val : def;
  };
  const OPEN = new Set(['plan', 'checks', 'pantry', 'owned', 'blocked']);
  const s: State = merge(d, raw, false);
  // Recipes that no longer exist would crash every screen.
  for (const [date, day] of Object.entries(s.plan)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isObject(day)) { delete s.plan[date]; continue; }
    for (const m of Object.keys(day) as Meal[]) {
      const slot = day[m] as Slot | undefined;
      if (!MEALS.includes(m) || !slot || !['recipe', 'out', 'leftovers'].includes(slot.kind) || (slot.kind === 'recipe' && !hasRecipe(slot.id))) delete day[m];
    }
  }
  for (const m of MEALS) s.tray[m] = s.tray[m].filter((id) => typeof id === 'string' && hasRecipe(id));
  // Jokes added since this was saved. Someone who allowed one has it down as false.
  for (const r of RECIPES) if (r.joke) s.blocked[r.id] ??= true;
  s.extras = s.extras.filter((e) => isObject(e) && typeof e.name === 'string').map((e) => ({ ...e, price: Number(e.price) || 0 }));
  s.nextExtra = Math.max(s.nextExtra, ...s.extras.map((e) => e.id + 1));
  if (!MEALS.some((m) => s.meals[m])) s.meals.dinner = true;
  s.servings = Math.min(12, Math.max(1, Math.round(s.servings) || 4));
  s.weekStartsOn = s.weekStartsOn === 0 ? 0 : 1;
  return s;
}

function load(): State {
  try { return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return defaults(); }
}

/** Moves on from days that have passed. */
export function roll(s: State, now = new Date()): State {
  const today = dateKey(now), week = weekStart(today, s.weekStartsOn), next = { ...s };
  if (s.mode === 'next') {
    if (s.modeWeek && s.modeWeek <= week) { next.mode = 'rest'; next.modeWeek = ''; }
    else next.modeWeek = addDays(week, 7);
  }
  next.custom = s.custom.filter((d) => d >= today);
  if (s.mode === 'custom' && !next.custom.length && s.custom.length) next.mode = 'rest';
  const oldest = addDays(today, -60);
  next.plan = Object.fromEntries(Object.entries(s.plan).filter(([d]) => d >= oldest));
  next.checks = Object.fromEntries(Object.entries(s.checks).filter(([d]) => d >= addDays(week, -7)));
  next.snoozed = s.snoozed.filter((x) => x.at > now.getTime());
  return next;
}

let state = roll(load());
const listeners = new Set<() => void>();
let day = dateKey(new Date());

export const getState = () => state;
export function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  cache = null;
  save();
  listeners.forEach((l) => l());
  queueReminders();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.error('Could not save', e); }
}
export function replaceState(raw: unknown) { set(roll(sanitize(raw))); }

/** Re-checks the calendar when the app comes back or midnight passes. */
export function tick() {
  if (dateKey(new Date()) === day) return;
  day = dateKey(new Date());
  set(roll(state));
}

// Another tab of the website changed something.
if (typeof addEventListener === 'function') addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  state = load();
  cache = null;
  listeners.forEach((l) => l());
});

export function useStore(): State {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { listeners.add(bump as () => void); return () => { listeners.delete(bump as () => void); }; }, []);
  return state;
}

// ---- Derived

interface Derived { days: string[]; meals: Meal[]; planned: PlannedMeal[]; list: GroceryList; period: string }
let cache: Derived | null = null;
export function derived(): Derived {
  if (cache) return cache;
  const days = visibleDays(state.mode, state.custom, state.weekStartsOn);
  const meals = MEALS.filter((m) => state.meals[m]);
  const planned = plannedMeals(state.plan, days, meals, state.servings);
  const list = buildGroceryList(cooksOf(planned), { pantry: state.pantry, owned: state.owned, units: state.units });
  return (cache = { days, meals, planned, list, period: weekStart(days[0] ?? dateKey(new Date()), state.weekStartsOn) });
}

export const tab = (): Meal => (state.meals[state.mealTab] ? state.mealTab : derived().meals[0]);
export const usedIds = (meal: Meal): string[] => [
  ...derived().days.flatMap((d) => { const s = state.plan[d]?.[meal]; return s?.kind === 'recipe' ? [s.id] : []; }),
  ...state.tray[meal],
];
export const isPicked = (id: string, meal: Meal) => usedIds(meal).includes(id);
export const visibleExtras = () => state.extras.filter((e) => !e.done || e.done === derived().period);

/** Ticked, and the week hasn't come to need more since. */
export function isChecked(id: string): boolean {
  const had = state.checks[derived().period]?.[id];
  if (had === undefined) return false;
  const item = derived().list.sections.flatMap((s) => s.items).find((i) => i.id === id);
  return !item || item.need <= had * 1.03 + 1e-6;
}
export const boughtAmount = (id: string) => state.checks[derived().period]?.[id];

export function totals() {
  const spent = visibleExtras().reduce((n, e) => n + e.price, 0);
  const extras = state.budgetOn ? Math.max(state.budget, spent) : spent;
  const meals = derived().list.total;
  return { meals, spent, extras, all: meals + extras };
}

const dollars = (n: number) => `$${Math.round(n)}`;
export function totalLine() {
  const t = totals();
  return `Est. ${dollars(t.meals)} food + ${money(t.extras)} snacks & extras = ${grandTotal()}`;
}
export function grandTotal() { const t = totals(); return dollars(Math.round(t.meals) + t.extras); }
/** The list as it is copied, shared and saved. */
export function outputText(md: boolean) {
  const { list, days, period } = derived();
  return listText(list, visibleExtras(), days, isChecked, period, totalLine(), md, state.output);
}

export function upcomingReminders(now = new Date()): Reminder[] {
  const s = state, today = dateKey(now), meals = MEALS.filter((m) => s.meals[m]);
  const dates = [...new Set([...Object.keys(s.plan), ...derived().days])].filter((d) => d >= today).sort();
  const planned = plannedMeals(s.plan, dates, meals, s.servings);
  const hasPlan = planned.some((p) => p.slot.kind === 'recipe');
  const nipDays = hasPlan && s.meals.dinner ? derived().days.filter((d) => !s.plan[d]?.dinner) : [];
  // A snoozed reminder goes away with its meal.
  const stillOn = (x: State['snoozed'][number]) => { const m = x.date && x.meal ? s.plan[x.date]?.[x.meal] : undefined; return !x.date || (m?.kind === 'recipe' && m.id === x.recipeId); };
  const snoozed: Reminder[] = s.snoozed.filter(stillOn).map((x) => ({ ...x, kind: 'cook' as const, at: new Date(x.at) })).filter((x) => x.at > now);
  return [...buildReminders(planned, nipDays, s.reminders, now), ...snoozed].sort((a, b) => a.at.getTime() - b.at.getTime());
}

// ---- Reminders follow every change, but not every keystroke.

let timer: ReturnType<typeof setTimeout> | undefined;
let lastScheduled = '';
export function flushReminders() {
  clearTimeout(timer);
  const list = upcomingReminders();
  const sig = JSON.stringify(list);
  if (sig === lastScheduled) return;
  lastScheduled = sig;
  void scheduleReminders(list);
}
export function queueReminders() {
  clearTimeout(timer);
  timer = setTimeout(flushReminders, 700);
}

// ---- Toast

export interface Toast { text: string; undo?: () => void }
let toast: Toast | null = null, toastTimer: ReturnType<typeof setTimeout> | undefined;
export const getToast = () => toast;
export function flash(text: string, undo?: () => void) {
  clearTimeout(toastTimer);
  toast = { text, undo };
  listeners.forEach((l) => l());
  toastTimer = setTimeout(() => { toast = null; listeners.forEach((l) => l()); }, undo ? 5000 : 2200);
}
export function dismissToast() { clearTimeout(toastTimer); toast = null; listeners.forEach((l) => l()); }

/** Runs a change to the week and offers to take it back. */
function change(text: string, patch: Partial<State>) {
  const { plan, tray } = state;
  set(patch);
  flash(text, () => { set({ plan, tray }); dismissToast(); });
}

// ---- Actions

const dayName = (d: string) => DOW[weekday(d)];
const without = (list: string[], id: string) => list.filter((x) => x !== id);

/** The + on a recipe: onto the first open day, or off the week again. */
export function toggleRecipe(id: string, meal: Meal, verb = 'Added') {
  const name = recipe(id).name, { days, meals } = derived();
  if (isPicked(id, meal)) {
    let plan = state.plan;
    for (const d of days) { const s = plan[d]?.[meal]; if (s?.kind === 'recipe' && s.id === id) plan = setSlot(plan, d, meal, undefined); }
    return change(`${name} removed`, { plan, tray: { ...state.tray, [meal]: without(state.tray[meal], id) } });
  }
  const open = firstEmpty(state.plan, days, meal);
  const which = meals.length > 1 ? ` ${MEAL_LABEL[meal].toLowerCase()}` : '';
  if (open) change(`${verb} ${name} for ${dayName(open)}${which}`, { plan: setSlot(state.plan, open, meal, { kind: 'recipe', id }) });
  else change(`${verb} ${name}, no open day yet`, { tray: { ...state.tray, [meal]: [...state.tray[meal], id] } });
}

export function putSlot(date: string, meal: Meal, slot: Slot | undefined, text?: string) {
  let tray = state.tray;
  if (slot?.kind === 'recipe') tray = { ...tray, [meal]: without(tray[meal], slot.id) };
  const patch = { plan: setSlot(state.plan, date, meal, slot), tray };
  if (text) change(text, patch);
  else set(patch);
}
export const clearSlot = (date: string, meal: Meal) => putSlot(date, meal, undefined, `${dayName(date)} ${MEAL_LABEL[meal].toLowerCase()} is NIP now`);
export const swap = (meal: Meal, a: string, b: string) => { if (a !== b) set({ plan: swapSlots(state.plan, meal, a, b) }); };

export function placeFromTray(meal: Meal, id: string, date?: string) {
  const target = date ?? firstEmpty(state.plan, derived().days, meal);
  if (!target) return flash(`No open ${MEAL_LABEL[meal].toLowerCase()} days. Clear one first.`);
  putSlot(target, meal, { kind: 'recipe', id });
}

/** No repeats across the whole week, lunches and dinners together. */
function pickContext(cooks = cooksOf(derived().planned), used = MEALS.flatMap(usedIds)) {
  const first = derived().days[0] ?? dateKey(new Date());
  return { blocked: state.blocked, used: new Set(used), recent: recentRecipes(state.plan, first), cooks };
}

export function pickForMe(filters: Filters) {
  const meal = tab();
  const r = pickRecipe(filterRecipes(meal, filters, state.servings), pickContext());
  if (!r) return flash('Nothing left to pick with these filters');
  toggleRecipe(r.id, meal, 'Picked');
}

export function pickForSlot(date: string, meal: Meal) {
  const r = pickRecipe(filterRecipes(meal, NO_FILTERS, state.servings), pickContext());
  if (!r) return flash('Nothing left to pick');
  putSlot(date, meal, { kind: 'recipe', id: r.id }, `Picked ${r.name}`);
}

/** Tray first, then random picks that go well with what is already there. */
export function fillEmpty() {
  let { plan } = state, n = 0;
  const tray = { ...state.tray }, { days, meals } = derived();
  for (const meal of meals) {
    tray[meal] = [...tray[meal]];
    for (const d of days) {
      if (plan[d]?.[meal]) continue;
      let id = tray[meal].shift();
      if (!id) {
        const cooks = cooksOf(plannedMeals(plan, days, meals, state.servings));
        const used = [...cooks.map((c) => c.recipeId), ...MEALS.flatMap((m) => tray[m])];
        id = pickRecipe(filterRecipes(meal, NO_FILTERS, state.servings), pickContext(cooks, used))?.id;
      }
      if (!id) continue;
      plan = setSlot(plan, d, meal, { kind: 'recipe', id });
      n++;
    }
  }
  if (n) change(`Filled ${n} slot${n > 1 ? 's' : ''}`, { plan, tray });
  else flash('No empty slots to fill');
}

/** How many of last week's meals would fit into open days. */
export const repeatable = () => repeatLastWeek(state.plan, derived().days, derived().meals).count;
export function repeatWeek() {
  const r = repeatLastWeek(state.plan, derived().days, derived().meals);
  change(`Repeated ${r.count} meal${r.count > 1 ? 's' : ''} from last week`, { plan: r.plan });
}

export function clearWeek() {
  let { plan } = state;
  for (const d of derived().days) for (const m of derived().meals) plan = setSlot(plan, d, m, undefined);
  change('Week cleared', { plan });
}

/** Rather not buy a Dutch oven for one dinner: replace the recipe with one that suits your kitchen. */
export function swapForGear(recipeId: string) {
  let { plan } = state, last = '';
  const used = new Set(MEALS.flatMap(usedIds));
  for (const p of derived().planned) {
    if (p.slot.kind !== 'recipe' || p.slot.id !== recipeId) continue;
    const pool = filterRecipes(p.meal, NO_FILTERS, state.servings).filter((r) => !needsMissingGear(r.id, state.owned));
    const cooks = cooksOf(derived().planned).filter((c) => c.recipeId !== recipeId);
    const r = pickRecipe(pool, { ...pickContext(cooks), used });
    if (!r) continue;
    used.add(r.id);
    plan = setSlot(plan, p.date, p.meal, { ...p.slot, id: r.id });
    last = r.name;
  }
  if (last) change(`${recipe(recipeId).name} is now ${last}`, { plan });
  else flash('Nothing else fits your kitchen');
}

export function toggleMeal(m: Meal) {
  const meals = { ...state.meals, [m]: !state.meals[m] };
  if (!MEALS.some((x) => meals[x])) return flash('Plan at least one meal');
  set({ meals, mealTab: meals[m] && !state.meals[state.mealTab] ? m : state.mealTab });
}

export function setMode(mode: Mode) {
  const custom = mode === 'custom' && !state.custom.length ? derived().days.filter((d) => d < addDays(dateKey(new Date()), 14)) : state.custom;
  set({ mode, custom, modeWeek: mode === 'next' ? addDays(weekStart(dateKey(new Date()), state.weekStartsOn), 7) : '' });
}
export const toggleDay = (d: string) => set({ custom: state.custom.includes(d) ? without(state.custom, d) : [...state.custom, d].sort() });

export function toggleCheck(id: string, need: number) {
  const { period } = derived(), checks = { ...state.checks[period] };
  if (isChecked(id)) delete checks[id];
  else checks[id] = need;
  set({ checks: { ...state.checks, [period]: checks } });
}

export function addExtra(name: string, price: number) {
  set({ extras: [...state.extras, { id: state.nextExtra, name, price, done: null }], nextExtra: state.nextExtra + 1 });
}

export const toggleIn = (key: 'pantry' | 'owned' | 'blocked', id: string) => set({ [key]: { ...state[key], [id]: !state[key][id] } });
export const setReminders = (patch: Partial<ReminderSettings>) => set({ reminders: { ...state.reminders, ...patch } });
export const setServings = (n: number) => set({ servings: Math.min(12, Math.max(1, n)) });

export function snooze(e: { title: string; body: string; recipeId?: string; date?: string; meal?: string }, minutes = 10) {
  const at = Date.now() + minutes * 60_000;
  set({ snoozed: [...state.snoozed, { id: (at % 2_000_000_000) + 1, at, title: e.title, body: e.body, recipeId: e.recipeId, date: e.date, meal: e.meal as Meal | undefined }] });
  flushReminders();
}
export { recipeFits };

/** Redraws after a change that isn't part of the saved state. */
export const redraw = () => listeners.forEach((l) => l());
