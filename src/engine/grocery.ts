import { AISLES, gearItem, ingredient, recipe } from './catalog.ts';
import type { Aisle, Ingredient, Recipe, UnitSystem } from './types.ts';
import { formatAmount, toBase } from './units.ts';

/** One pot of something: a recipe and how many servings to make (leftovers included). */
export interface Cook {
  recipeId: string;
  servings: number;
}

export interface Purchase {
  /** "1 dozen", "2 × 8 oz bag"; empty for things sold loose. */
  label: string;
  /** How much you end up with, in the base unit. */
  qty: number;
  cost: number;
  leftover: number;
}

export interface GroceryItem {
  id: string;
  name: string;
  aisle: Aisle;
  /** In the base unit. */
  need: number;
  /** Amounts the catalog can't convert, kept separate instead of guessed at. */
  extra: { qty: number; unit: string }[];
  sources: { name: string; amount: string }[];
  purchase: Purchase;
  amount: string;
}

export interface GroceryList {
  sections: { id: Aisle; name: string; items: GroceryItem[] }[];
  /** On hand already (My Pantry), so left off. */
  skipped: GroceryItem[];
  missingGear: { id: string; name: string; recipes: { id: string; name: string }[] }[];
  /** Estimated price at the till: whole packs, pantry items excluded. */
  total: number;
  meals: number;
}

/** Recipe amount for the servings; bay leaves and foil don't scale. */
export function scaled(ing: Ingredient, qty: number, r: Recipe, servings: number): number {
  return ing.scales === false ? qty : (qty * servings) / r.servings;
}

/** "head" -> "heads", "pack of 8" -> "packs of 8", "loaf" -> "loaves". */
function plural(label: string): string {
  if (label.endsWith('dozen')) return label;
  const [, noun, rest] = /^(.*?)( of .*)?$/.exec(label)!;
  return noun.replace(/f$/, 'v').replace(/(x|ch|v)$/, '$1e') + 's' + (rest ?? '');
}

const SLACK = 1.03; // Don't buy a second bag of cheese over a rounding crumb.

/** Cheapest way to buy at least `need`, on a tie the one that wastes less. */
export function choosePurchase(ing: Ingredient, need: number): Purchase {
  if (ing.toTaste) return { label: '', qty: 0, cost: ing.buyAs[0].price, leftover: 0 };
  const loose = ing.buyAs.find((p) => p.loose);
  if (loose) {
    const step = ing.baseUnit === 'each' ? 1 : 0.25;
    const qty = Math.ceil(need / step - 0.03) * step;
    return { label: '', qty, cost: (qty / loose.qty) * loose.price, leftover: Math.max(0, qty - need) };
  }
  const packs = ing.buyAs;
  let best: { counts: number[]; qty: number; cost: number } | null = null;
  const search = (i: number, counts: number[], qty: number, cost: number) => {
    if (qty * SLACK >= need && (qty > 0 || need === 0)) {
      if (!best || cost < best.cost - 1e-9 || (Math.abs(cost - best.cost) < 1e-9 && qty < best.qty)) best = { counts: [...counts], qty, cost };
      return;
    }
    if (i >= packs.length) return;
    const max = Math.ceil(need / packs[i].qty);
    for (let n = 0; n <= max; n++) search(i + 1, [...counts, n], qty + n * packs[i].qty, cost + n * packs[i].price);
  };
  search(0, [], 0, 0);
  const b = best!;
  const label = b.counts
    .map((n, i) => [n, packs[i].label] as const)
    .filter(([n]) => n > 0)
    .map(([n, l]) => (/^\d/.test(l) ? `${n} × ${l}` : `${n} ${n === 1 ? l : plural(l)}`))
    .join(' + ');
  return { label, qty: b.qty, cost: b.cost, leftover: Math.max(0, b.qty - need) };
}

/** Price of just the amount a recipe uses, for the recipe cards. */
export function recipeCost(r: Recipe, servings: number): number {
  let sum = 0;
  for (const ri of r.ingredients) {
    const ing = ingredient(ri.id);
    if (ing.toTaste) continue;
    const base = toBase(ing, scaled(ing, ri.qty, r, servings), ri.unit);
    const unitPrice = Math.min(...ing.buyAs.map((p) => p.price / p.qty));
    sum += (base ?? 0) * unitPrice;
  }
  return sum;
}

export function buildGroceryList(
  cooks: Cook[],
  opts: { pantry: Record<string, boolean>; owned: Record<string, boolean>; units?: UnitSystem },
): GroceryList {
  const units = opts.units ?? 'us';
  const items = new Map<string, GroceryItem>();
  const gear = new Map<string, GroceryList['missingGear'][number]>();

  for (const cook of cooks) {
    const r = recipe(cook.recipeId);
    for (const ri of r.ingredients) {
      const ing = ingredient(ri.id);
      const qty = scaled(ing, ri.qty, r, cook.servings);
      let item = items.get(ing.id);
      if (!item) {
        item = { id: ing.id, name: ing.name, aisle: ing.aisle, need: 0, extra: [], sources: [], purchase: null!, amount: '' };
        items.set(ing.id, item);
      }
      const base = toBase(ing, qty, ri.unit);
      if (base !== null) item.need += base;
      else {
        const same = item.extra.find((e) => e.unit === ri.unit);
        if (same) same.qty += qty;
        else item.extra.push({ qty, unit: ri.unit });
      }
      item.sources.push({ name: r.name, amount: formatAmount(ing, qty, ri.unit, units) });
    }
    for (const g of r.gear) {
      if (g.optional || opts.owned[g.id]) continue;
      const entry = gear.get(g.id) ?? { id: g.id, name: gearItem(g.id).name, recipes: [] };
      if (!entry.recipes.some((x) => x.id === r.id)) entry.recipes.push({ id: r.id, name: r.name });
      gear.set(g.id, entry);
    }
  }

  for (const item of items.values()) {
    const ing = ingredient(item.id);
    item.purchase = choosePurchase(ing, item.need);
    // You can't buy 1½ onions, but a recipe can use them.
    const shown = ing.baseUnit === 'each' ? Math.ceil(item.need - 0.03) : item.need;
    const parts = item.need > 0 || ing.toTaste ? [formatAmount(ing, shown, ing.baseUnit, units)] : [];
    for (const e of item.extra) parts.push(formatAmount(ing, e.qty, e.unit, units));
    item.amount = parts.join(' + ');
  }

  const all = [...items.values()].sort((a, b) => a.name.localeCompare(b.name));
  const toBuy = all.filter((i) => !opts.pantry[i.id]);
  return {
    sections: AISLES.map((a) => ({ ...a, items: toBuy.filter((i) => i.aisle === a.id) })).filter((s) => s.items.length),
    skipped: all.filter((i) => opts.pantry[i.id]),
    missingGear: [...gear.values()],
    total: toBuy.reduce((n, i) => n + i.purchase.cost, 0),
    meals: cooks.length,
  };
}

export const money = (n: number) => '$' + (Math.round(n * 100) % 100 ? n.toFixed(2) : String(Math.round(n)));
