import type { Ingredient, UnitSystem } from './types.ts';

const MASS: Record<string, number> = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592 };
const VOLUME: Record<string, number> = {
  ml: 1, l: 1000, tsp: 4.92892, tbsp: 14.7868, fl_oz: 29.5735, cup: 236.588, pint: 473.176, quart: 946.353, gallon: 3785.41,
};

/** How many `to` are in one `from`, if both measure the same kind of thing. */
export function standardFactor(from: string, to: string): number | null {
  if (from === to) return 1;
  for (const kind of [MASS, VOLUME]) if (from in kind && to in kind) return kind[from] / kind[to];
  return null;
}

/** Converts to the ingredient's base unit. null = the catalog doesn't know how, so the caller must keep it separate. */
export function toBase(ing: Ingredient, qty: number, unit: string): number | null {
  const direct = standardFactor(unit, ing.baseUnit);
  if (direct !== null) return qty * direct;
  for (const [u, perOne] of Object.entries(ing.conv ?? {})) {
    const f = standardFactor(unit, u);
    if (f !== null) return qty * f * perOne;
  }
  return null;
}

const FRACTIONS: [number, string][] = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];

/** Kitchen-friendly number: 1.333 -> 1⅓. Never shows decimals. */
export function fraction(q: number): string {
  if (q >= 10) return String(Math.round(q));
  const whole = Math.floor(q);
  let best = FRACTIONS[0];
  for (const f of FRACTIONS) if (Math.abs(q - whole - f[0]) < Math.abs(q - whole - best[0])) best = f;
  const n = whole + (best[0] === 1 ? 1 : 0);
  return (n ? String(n) : '') + best[1] || '¼';
}

const ABBREVIATED = new Set(['tsp', 'tbsp', 'oz', 'lb', 'g', 'kg', 'ml', 'l', 'fl_oz']);
const NAMES: Record<string, string> = { fl_oz: 'fl oz', l: 'L' };

function withUnit(q: number, unit: string): string {
  const n = fraction(q);
  if (unit === 'each') return n;
  const name = NAMES[unit] ?? unit;
  const plural = !ABBREVIATED.has(unit) && q > 1.01 ? (/(x|ch)$/.test(name) ? 'es' : 's') : '';
  return `${n} ${name}${plural}`;
}

const round = (n: number, to: number) => Math.max(to, Math.round(n / to) * to);
const grams = (g: number) => (g >= 1000 ? `${+(g / 1000).toFixed(2)} kg` : `${round(g, 5)} g`);
const isNiceCup = (cups: number) => [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1].some((f) => Math.abs((cups % 1) - f) < 0.02) || Math.abs(cups - Math.round(cups)) < 0.02;

/** Shows an amount (in any unit) the way a person would write it. */
export function formatAmount(ing: Ingredient, qty: number, unit: string, system: UnitSystem = 'us'): string {
  if (ing.toTaste) return 'to taste';
  if (system === 'metric') {
    if (unit in MASS) return grams(qty * MASS[unit]);
    if (unit in VOLUME) {
      const ml = qty * VOLUME[unit];
      if (ml >= 60) {
        const perG = ing.conv?.g;
        const base = perG ? toBase(ing, qty, unit) : null;
        if (perG && base !== null) return grams(base / perG);
        return ml >= 1000 ? `${+(ml / 1000).toFixed(2)} L` : `${round(ml, 5)} ml`;
      }
    }
  }
  // Move to a neighbouring unit when the number would be silly (16 tbsp, 0.06 cup, 32 oz).
  if (unit === 'cup' && qty < 0.24) return formatAmount(ing, qty * 16, 'tbsp', system);
  if (unit === 'tbsp' && qty >= 4 && isNiceCup(qty / 16)) return withUnit(qty / 16, 'cup');
  if (unit === 'tbsp' && qty < 0.95) return withUnit(qty * 3, 'tsp');
  if (unit === 'tsp' && qty >= 3 && Math.abs(qty / 1.5 - Math.round(qty / 1.5)) < 0.05) return withUnit(qty / 3, 'tbsp');
  if (unit === 'oz' && qty >= 16) return withUnit(qty / 16, 'lb');
  return withUnit(qty, unit);
}
