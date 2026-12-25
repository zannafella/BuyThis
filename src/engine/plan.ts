import { hasRecipe, recipe } from './catalog.ts';
import { addDays, dateKey, weekStart } from './dates.ts';
import type { Cook } from './grocery.ts';
import type { Meal, Plan, Recipe, Slot } from './types.ts';
import { MEALS } from './types.ts';

export type Mode = 'rest' | 'next' | 'custom';

export const totalMinutes = (r: Recipe) => (r.prepMinutes === null || r.cookMinutes === null ? null : r.prepMinutes + r.cookMinutes);

/** The days being planned and shopped for. */
export function visibleDays(mode: Mode, custom: string[], start: number, now = new Date()): string[] {
  const today = dateKey(now);
  if (mode === 'custom') return custom.filter((k) => k >= today).sort();
  const next = addDays(weekStart(today, start), 7);
  const from = mode === 'rest' ? today : next;
  const to = mode === 'rest' ? next : addDays(next, 7);
  const days: string[] = [];
  for (let k = from; k < to; k = addDays(k, 1)) days.push(k);
  return days;
}

export interface PlannedMeal {
  date: string;
  meal: Meal;
  slot: Slot;
  /** For recipes: servings including any leftovers taken from it. For leftovers: servings eaten. */
  servings: number;
  /** For leftovers: the meal they come from, if there is one. */
  from?: PlannedMeal;
}

/** All filled slots in eating order, with leftovers linked to (and added onto) the recipe before them. */
export function plannedMeals(plan: Plan, days: string[], meals: Meal[], defaultServings: number): PlannedMeal[] {
  const out: PlannedMeal[] = [];
  let last: PlannedMeal | undefined;
  for (const date of days) {
    for (const meal of MEALS) {
      const slot = plan[date]?.[meal];
      if (!slot || !meals.includes(meal)) continue;
      if (slot.kind === 'recipe') {
        if (!hasRecipe(slot.id)) continue;
        last = { date, meal, slot, servings: slot.servings ?? defaultServings };
        out.push(last);
      } else if (slot.kind === 'leftovers') {
        if (last) last.servings += defaultServings;
        out.push({ date, meal, slot, servings: defaultServings, from: last });
      } else out.push({ date, meal, slot, servings: 0 });
    }
  }
  return out;
}

export const cooksOf = (planned: PlannedMeal[]): Cook[] =>
  planned.flatMap((p) => (p.slot.kind === 'recipe' ? [{ recipeId: p.slot.id, servings: p.servings }] : []));

export function setSlot(plan: Plan, date: string, meal: Meal, slot: Slot | undefined): Plan {
  const day = { ...plan[date] };
  if (slot) day[meal] = slot;
  else delete day[meal];
  const next = { ...plan, [date]: day };
  if (!Object.keys(day).length) delete next[date];
  return next;
}

export function swapSlots(plan: Plan, meal: Meal, a: string, b: string): Plan {
  const sa = plan[a]?.[meal], sb = plan[b]?.[meal];
  return setSlot(setSlot(plan, a, meal, sb), b, meal, sa);
}

export const firstEmpty = (plan: Plan, days: string[], meal: Meal) => days.find((d) => !plan[d]?.[meal]);

/** Copies last week's meals onto the same weekdays, only where nothing is planned yet. */
export function repeatLastWeek(plan: Plan, days: string[], meals: Meal[]): { plan: Plan; count: number } {
  let next = plan, count = 0;
  for (const date of days) {
    for (const meal of meals) {
      const old = plan[addDays(date, -7)]?.[meal];
      if (!old || next[date]?.[meal]) continue;
      next = setSlot(next, date, meal, old);
      count++;
    }
  }
  return { plan: next, count };
}

/** Recipe ids cooked in the `span` days before `day`. */
export function recentRecipes(plan: Plan, day: string, span = 14): Set<string> {
  const from = addDays(day, -span), ids = new Set<string>();
  for (const [date, slots] of Object.entries(plan)) {
    if (date < from || date >= day) continue;
    for (const s of Object.values(slots)) if (s?.kind === 'recipe') ids.add(s.id);
  }
  return ids;
}

export const recipeFits = (id: string, meal: Meal) => recipe(id).meals.includes(meal);
