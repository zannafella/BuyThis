import { ingredient, recipe, RECIPES } from './catalog.ts';
import { buildGroceryList, recipeCost } from './grocery.ts';
import type { Cook } from './grocery.ts';
import { totalMinutes } from './plan.ts';
import type { Cuisine, Meal, Recipe } from './types.ts';
import { ASIAN, CUISINES } from './types.ts';

export interface Filters {
  query: string;
  /** 0 = any. Price is for the whole recipe at the current servings. */
  price: number;
  time: number;
  cal: number;
  tag: string;
  cuisine: Cuisine | '';
  sort: '' | 'price' | 'time' | 'cal' | 'cuisine';
}
export const NO_FILTERS: Filters = { query: '', price: 0, time: 0, cal: 0, tag: '', cuisine: '', sort: '' };

const words = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function filterRecipes(meal: Meal, f: Filters, servings: number): Recipe[] {
  const terms = words(f.query).split(/\s+/).filter(Boolean);
  const list = RECIPES.filter((r) => {
    const mins = totalMinutes(r);
    if (!r.meals.includes(meal)) return false;
    if (f.price && recipeCost(r, servings) > f.price) return false;
    if (f.time && (mins === null || mins > f.time)) return false;
    if (f.cal && r.caloriesPerServing > f.cal) return false;
    if (f.tag && !r.tags.includes(f.tag)) return false;
    if (f.cuisine && r.cuisine !== f.cuisine) return false;
    if (!terms.length) return true;
    const text = words([r.name, r.cuisine, ASIAN.includes(r.cuisine) ? 'asian' : '', ...r.tags, ...r.ingredients.map((i) => ingredient(i.id).name)].join(' '));
    return terms.every((t) => text.includes(t));
  });
  const key = {
    price: (r: Recipe) => recipeCost(r, servings),
    time: (r: Recipe) => totalMinutes(r) ?? Infinity,
    cal: (r: Recipe) => r.caloriesPerServing,
    cuisine: (r: Recipe) => CUISINES.indexOf(r.cuisine),
  };
  if (f.sort) { const k = key[f.sort]; list.sort((a, b) => k(a) - k(b) || a.name.localeCompare(b.name)); }
  return list;
}

/** Higher = shares more of what this week already buys, and most of all what would be left over. */
export function pickWeight(r: Recipe, cooks: Cook[]): number {
  if (!cooks.length) return 1;
  const list = buildGroceryList(cooks, { pantry: {}, owned: {} });
  const bought = new Map(list.sections.flatMap((s) => s.items).map((i) => [i.id, i]));
  let w = 1;
  for (const ri of r.ingredients) {
    const ing = ingredient(ri.id), item = bought.get(ri.id);
    if (!item || ing.staple || ing.consumable || ing.toTaste) continue;
    w += item.purchase.leftover > item.purchase.qty * 0.2 ? 2 : 0.75;
  }
  return Math.min(w, 7);
}

/** Pick for Me. Never repeats this week, avoids the last two weeks unless nothing else is left. */
export function pickRecipe(
  pool: Recipe[],
  ctx: { blocked: Record<string, boolean>; used: Set<string>; recent: Set<string>; cooks: Cook[]; random?: () => number },
): Recipe | null {
  const allowed = pool.filter((r) => !ctx.blocked[r.id] && !ctx.used.has(r.id));
  const fresh = allowed.filter((r) => !ctx.recent.has(r.id));
  const from = fresh.length ? fresh : allowed;
  if (!from.length) return null;
  const weights = from.map((r) => pickWeight(r, ctx.cooks));
  let n = (ctx.random ?? Math.random)() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < from.length; i++) if ((n -= weights[i]) < 0) return from[i];
  return from[from.length - 1];
}

export const needsMissingGear = (id: string, owned: Record<string, boolean>) =>
  recipe(id).gear.some((g) => !g.optional && !owned[g.id]);
