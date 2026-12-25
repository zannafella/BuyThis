// What a recipe or ingredient must be before it ships. Used by the tests and by tools/recipes.mjs, not by the app.
// Everything coming in is untrusted: written by people or agents, possibly wrong.
import type { Aisle, Gear, Ingredient, Recipe } from './types.ts';
import { CUISINES, MEALS } from './types.ts';
import { standardFactor, toBase } from './units.ts';

export interface Catalog { recipes: Recipe[]; ingredients: Ingredient[]; gear: Gear[] }
export interface Verdict<T> { errors: string[]; warnings: string[]; value?: T }

export const AISLE_IDS: Aisle[] = ['produce', 'meat', 'dairy', 'bakery', 'pantry', 'frozen', 'household', 'other'];
export const MEASURES = ['g', 'kg', 'oz', 'lb', 'ml', 'l', 'tsp', 'tbsp', 'fl_oz', 'cup', 'pint', 'quart', 'gallon'];
export const COUNTS = ['each', 'stalk', 'clove', 'head', 'slice', 'can', 'pack', 'packet', 'box', 'sheet', 'bunch'];
export const GLYPH_IDS = ['plate', 'bowl', 'pot', 'pan', 'pasta', 'egg', 'pancake', 'sandwich', 'burger', 'taco', 'wrap', 'salad', 'fish', 'drumstick', 'steak', 'pizza', 'soup', 'rice', 'skewer', 'hotdog', 'cup'];
/** Style tags. "quick" and "vegetarian" are worked out, never typed in. */
export const TAG_IDS = ['healthy', 'comfort', 'one-pot', 'one-pan', 'sheet-pan', 'make-ahead', 'no-cook', 'spicy', 'seafood', 'weekend', 'griddle', 'stovetop', 'handheld', 'freezes-well', 'hearty', 'oven', 'salad', 'skillet', 'easy-cleanup', 'fall', 'slow-cooker', 'wok', 'date-night', 'grill', 'soup', 'noodles'];

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isNum = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
const isText = (x: unknown, min: number, max: number): x is string => typeof x === 'string' && x.trim() === x && x.length >= min && x.length <= max && !/[<>\n\r\t]|https?:/.test(x);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const extra = (x: Record<string, unknown>, allowed: string[]) => Object.keys(x).filter((k) => !allowed.includes(k));

const SMALL = new Set(['and', 'with', 'the', 'a', 'of', 'in', 'on', 'easy', 'classic', 'homemade', 'style', 'fresh']);
const wordsOf = (s: string) => [...new Set(s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
  .filter((w) => w && !SMALL.has(w)).map((w) => (/(oes|shes|ches)$/.test(w) ? w.slice(0, -2) : w.replace(/([^s])s$/, '$1'))))].sort();
/** 1 = the same words, 0 = nothing in common. */
export function similarity(a: string, b: string): number {
  const x = wordsOf(a), y = wordsOf(b), both = x.filter((w) => y.includes(w)).length;
  return both / (x.length + y.length - both || 1);
}
const nearest = (name: string, all: { id: string; name: string }[]) =>
  all.map((x) => ({ x, s: similarity(name, x.name) })).sort((a, b) => b.s - a.s)[0];

/** Other names for things the catalog already has. */
const ALIASES: [RegExp, string][] = [
  [/^(scallions?|spring onions?|salad onions?)$/, 'green-onion'], [/^(garbanzos?|garbanzo beans?)$/, 'chickpea'], [/^prawns?$/, 'shrimp'],
  [/^(aubergines?)$/, 'eggplant'], [/^(courgettes?)$/, 'zucchini'], [/^(capsicums?|(red|green|yellow) (bell )?peppers?)$/, 'bell-pepper'],
  [/^(coriander leaves|fresh coriander)$/, 'cilantro'], [/^(corn ?flour|corn starch)$/, 'cornstarch'], [/^(all-purpose|plain|wheat) flour$/, 'flour'],
  [/^((kosher|sea|table) )?salt$|^(black )?pepper$|^salt (and|&) pepper$/, 'salt-pepper'], [/^(canola|sunflower|neutral|cooking) oil$/, 'vegetable-oil'],
  [/^(white|granulated|caster) sugar$/, 'sugar'], [/^(minced|ground) beef|beef mince$/, 'ground-beef'], [/^(double|whipping) cream$/, 'heavy-cream'], [/^((long.grain|white|jasmine|basmati) )?rice$/, 'rice'],
];
const MEATY = /\b(beef|pork|chicken|turkey|duck|lamb|goat|veal|bacon|ham|sausage|chorizo|salami|prosciutto|pancetta|meat|liver|oxtail|lard|gelatin|broth|stock|bouillon|dashi|bonito|fish|anchov(?:y|ies)|tuna|cod|tilapia|salmon|shrimp|crab|clams?|mussels?|squid|octopus|lobster|scallops?|oyster|sardines?|mackerel|eel|roe)\b/i;
const PLANTY = /vegetable|vegan|vegetarian|mushroom|coconut|plant|imitation bacon/i;

export function checkIngredient(x: unknown, cat: Catalog): Verdict<Ingredient> {
  const errors: string[] = [], warnings: string[] = [];
  if (!isObj(x)) return { errors: ['is not an object'], warnings };
  const bad = (ok: boolean, text: string) => { if (!ok) errors.push(text); return ok; };
  const odd = extra(x, ['id', 'name', 'aisle', 'baseUnit', 'conv', 'kcalPerUnit', 'buyAs', 'staple', 'scales', 'animal', 'source']);
  bad(!odd.length, `unknown fields: ${odd.join(', ')}`);
  bad(typeof x.id === 'string' && ID.test(x.id) && x.id.length <= 40, 'id must look like "fish-sauce"');
  if (bad(isText(x.name, 2, 40), 'name must be 2 to 40 characters of plain text')) {
    const name = x.name as string;
    const alias = ALIASES.find(([re, id]) => re.test(name.toLowerCase()) && cat.ingredients.some((i) => i.id === id));
    bad(!alias, `already in the catalog as "${alias?.[1]}": use that`);
    bad(!/^(water|ice)$/i.test(name), 'water and ice never go on a shopping list: leave them out');
    const near = nearest(name, cat.ingredients);
    if (near && near.s === 1) errors.push(`already in the catalog as "${near.x.id}": use that`);
    else if (near && near.s >= 0.5) warnings.push(`close to "${near.x.id}" (${near.x.name}): use that one if it would do`);
    if (MEATY.test(name) && !PLANTY.test(name)) bad(x.animal === 'meat' || x.animal === 'fish', 'sounds like it is not vegetarian: set "animal" to "meat" or "fish"');
  }
  bad(AISLE_IDS.includes(x.aisle as Aisle), `aisle must be one of ${AISLE_IDS.join(', ')}`);
  bad(x.aisle !== 'meat' || x.animal !== undefined, 'everything in the meat aisle needs "animal"');
  const units = [...MEASURES, ...COUNTS];
  const unitOk = bad(units.includes(x.baseUnit as string), `baseUnit must be one of ${units.join(', ')}`);
  let convOk = true;
  if (x.conv !== undefined) convOk = bad(isObj(x.conv) && Object.entries(x.conv).every(([u, n]) => units.includes(u) && u !== x.baseUnit && isNum(n, 0.0001, 10000)), 'conv must be { unit: how many base units one of it is }');
  if (bad(isNum(x.kcalPerUnit, 0, 6000), 'kcalPerUnit must be a number') && unitOk && convOk) {
    const k = x.kcalPerUnit as number, base = x.baseUnit as string;
    // Pure fat is 9 kcal per gram. Nothing beats it.
    const perGram = [[base, 1] as const, ...Object.entries((x.conv ?? {}) as Record<string, number>)]
      .map(([u, n]) => { const g = standardFactor(u, 'g'); return g ? (k * n) / g : null; }).filter((n) => n !== null);
    for (const n of perGram) bad(n <= 9.2, `${n.toFixed(1)} kcal per gram is impossible (pure fat is 9): check kcalPerUnit and conv`);
    const ml = standardFactor(base, 'ml');
    if (ml) bad(k / ml <= 8.6, `${(k / ml).toFixed(1)} kcal per ml is impossible (oil is 8.1): check kcalPerUnit`);
    const pairs = Object.entries((x.conv ?? {}) as Record<string, number>).map(([u, n]) => { const g = standardFactor(u, 'g'); return g ? g / n : null; }).filter((n) => n !== null);
    if (pairs.length > 1) bad(Math.max(...pairs) / Math.min(...pairs) < 1.15, 'the weights in conv contradict each other');
  }
  const packs = list(x.buyAs);
  if (bad(packs.length > 0, 'buyAs needs at least one pack')) packs.forEach((p, n) => {
    if (!isObj(p)) return void errors.push(`buyAs[${n}] is not an object`);
    bad(!extra(p, ['label', 'qty', 'price', 'loose']).length && isText(p.label, 2, 30) && isNum(p.qty, 0.01, 2000) && isNum(p.price, 0.2, 40) && (p.loose === undefined || typeof p.loose === 'boolean'),
      `buyAs[${n}] must be { label, qty (in base units), price ($0.20 to $40), loose? }`);
  });
  for (const k of ['staple', 'scales']) bad(x[k] === undefined || typeof x[k] === 'boolean', `${k} must be true or false`);
  bad(x.animal === undefined || x.animal === 'meat' || x.animal === 'fish', 'animal must be "meat", "fish" or left out');
  if (!isText(x.source, 5, 300)) errors.push('source must say where the calories come from, like "USDA FoodData Central: fish sauce, 35 kcal/100 g, 1 tbsp = 18 g" (no link)');
  if (errors.length) return { errors, warnings };
  const { source: _, ...value } = x;
  return { errors, warnings, value: value as unknown as Ingredient };
}

export function checkGear(x: unknown, cat: Catalog): Verdict<Gear> {
  if (!isObj(x) || extra(x, ['id', 'name']).length || typeof x.id !== 'string' || !ID.test(x.id) || !isText(x.name, 3, 30)) return { errors: ['must be { id: "bamboo-steamer", name: "Bamboo steamer" }'], warnings: [] };
  const near = nearest(x.name, cat.gear);
  return near?.s === 1 ? { errors: [`already in the catalog as "${near.x.id}": use that`], warnings: [] } : { errors: [], warnings: [], value: { id: x.id, name: x.name } };
}

export const kcalOf = (r: Pick<Recipe, 'ingredients' | 'servings'>, get: (id: string) => Ingredient) =>
  r.ingredients.reduce((n, i) => n + (toBase(get(i.id), i.qty, i.unit) ?? 0) * get(i.id).kcalPerUnit, 0) / r.servings;
const costOf = (r: Pick<Recipe, 'ingredients' | 'servings'>, get: (id: string) => Ingredient) =>
  r.ingredients.reduce((n, i) => n + (get(i.id).toTaste ? 0 : (toBase(get(i.id), i.qty, i.unit) ?? 0) * Math.min(...get(i.id).buyAs.map((p) => p.price / p.qty))), 0) / r.servings;

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const COUNT = `\\d+(?:\\.\\d+)?|half an|an?|${NUMBERS.slice(1).join('|')}`;
const amount = (s: string) => { const w = s.toLowerCase(); return w === 'half an' ? 0.5 : /^an?$/.test(w) ? 1 : NUMBERS.includes(w) ? NUMBERS.indexOf(w) : Number(w); };
/** "Don't leave them out longer than 2 hours" and "eat within 2 hours" are limits, not cooking. */
const LIMIT = /(?:\b(?:not|never|no|cannot)\b|n['’]t\b)[^.!?]*\b(?:longer|more) than\s*$|\b(?:no (?:longer|more) than|within)\s*$/i;
/** The longest time a step asks for, in minutes, taking the low end of "20 to 25 minutes". */
export function longestWait(steps: string[]): number {
  let most = 0;
  for (const s of steps) for (const m of s.matchAll(new RegExp(`\\b(${COUNT})(?:\\s*(?:to|or|-|–)\\s*(?:${COUNT}))?\\s*(hours?|hrs?|minutes?|mins?)\\b`, 'gi'))) {
    if (!LIMIT.test(s.slice(0, m.index))) most = Math.max(most, amount(m[1]) * (/^h/i.test(m[2]) ? 60 : 1));
  }
  return most;
}
const MENTIONS: [RegExp, RegExp][] = ['chicken', 'pork', 'lamb', 'turkey', 'shrimp', 'salmon', 'tofu', 'bacon', 'duck', 'crab'].map((w) => [new RegExp(`\\b${w}\\b`, 'i'), new RegExp(w, 'i')]);
MENTIONS.push([/\bbeef\b/i, /beef|steak|oxtail/i]);

export function checkRecipe(x: unknown, cat: Catalog): Verdict<Recipe> {
  const errors: string[] = [], warnings: string[] = [];
  if (!isObj(x)) return { errors: ['is not an object'], warnings };
  const bad = (ok: boolean, text: string) => { if (!ok) errors.push(text); return ok; };
  const odd = extra(x, ['id', 'name', 'meals', 'servings', 'prepMinutes', 'cookMinutes', 'caloriesPerServing', 'cuisine', 'tags', 'hue', 'glyph', 'sourceUrl', 'gear', 'ingredients', 'advance', 'steps']);
  bad(!odd.length, `unknown fields: ${odd.join(', ')}`);
  bad(typeof x.id === 'string' && ID.test(x.id) && x.id.length <= 50, 'id must look like "chicken-adobo"');
  bad(!cat.recipes.some((r) => r.id === x.id), `there is already a recipe "${x.id}"`);
  if (bad(isText(x.name, 3, 48), 'name must be 3 to 48 characters of plain text')) {
    const near = nearest(x.name as string, cat.recipes);
    if (near && near.s === 1) errors.push(`same dish as "${near.x.name}"`);
    else if (near && near.s >= 0.6) warnings.push(`might be the same dish as "${near.x.name}"`);
  }
  const meals = list(x.meals);
  bad(meals.length > 0 && new Set(meals).size === meals.length && meals.every((m) => MEALS.includes(m as never)), `meals must be some of ${MEALS.join(', ')}`);
  bad(x.servings === 4, 'servings must be 4 (scale the amounts; the app scales from there)');
  const times = bad(Number.isInteger(x.prepMinutes) && isNum(x.prepMinutes, 1, 120) && Number.isInteger(x.cookMinutes) && isNum(x.cookMinutes, 0, 720), 'prepMinutes (1 to 120) and cookMinutes (0 to 720) must be whole numbers');
  bad(CUISINES.includes(x.cuisine as never) && x.cuisine !== 'mystery', `cuisine must be one of ${CUISINES.filter((c) => c !== 'mystery').join(', ')}`);
  const tags = list(x.tags) as string[], own = tags.filter((t) => t !== 'quick' && t !== 'vegetarian');
  const strange = own.filter((t) => !TAG_IDS.includes(t));
  bad(!strange.length, `unknown tags: ${strange.join(', ')} (allowed: ${TAG_IDS.join(', ')})`);
  bad(own.length <= 4 && new Set(own).size === own.length, 'at most 4 different tags');
  bad(GLYPH_IDS.includes(x.glyph as string), `glyph must be one of ${GLYPH_IDS.join(', ')}`);
  bad(x.hue === undefined || isNum(x.hue, 0, 359), 'hue must be 0 to 359, or left out');
  if (x.sourceUrl === null || x.sourceUrl === undefined) warnings.push('no sourceUrl: amounts and times come from memory, so read this one closely');
  else bad(typeof x.sourceUrl === 'string' && x.sourceUrl.length <= 300 && URL.canParse(x.sourceUrl) && /^https:\/\/[^/?#@\s]+\.[a-z]{2,}([/?#]|$)/i.test(x.sourceUrl), 'sourceUrl must be a plain https link');

  const steps = list(x.steps), stepsOk = bad(steps.length >= 3 && steps.length <= 8 && steps.every((s) => isText(s, 12, 240)), 'steps must be 3 to 8 plain sentences of 12 to 240 characters (no links)');
  const text = stepsOk ? steps.join(' ') : '';
  if (stepsOk) bad(!steps.some((s) => /^\s*(step\s*)?\d+[.):]\s/i.test(s as string)), 'steps must not carry their own numbers');

  const gear = list(x.gear);
  bad(Array.isArray(x.gear) && new Set(gear.map((g) => isObj(g) && g.id)).size === gear.length, 'gear must be a list without repeats');
  for (const g of gear) if (!isObj(g) || extra(g, ['id', 'optional']).length || !cat.gear.some((y) => y.id === g.id)) errors.push(`gear ${JSON.stringify(g)} is not in the catalog: use a listed one or add it to "gear"`);

  const advance = list(x.advance);
  bad(x.advance === undefined || Array.isArray(x.advance), 'advance must be a list');
  for (const a of advance) bad(isObj(a) && !extra(a, ['type', 'text', 'hoursBefore']).length && ['thaw', 'marinate', 'prep'].includes(a.type as string) && isText(a.text, 8, 80) && isNum(a.hoursBefore, 1, 48), 'advance must be { type: thaw, marinate or prep, text (8 to 80 characters), hoursBefore: 1 to 48 }');

  const byId = new Map(cat.ingredients.map((i) => [i.id, i]));
  const ings = list(x.ingredients);
  let ingsOk = bad(ings.length >= 3 && ings.length <= 20, 'needs 3 to 20 ingredients');
  bad(new Set(ings.map((i) => isObj(i) && i.id)).size === ings.length, 'lists an ingredient twice: add the amounts up');
  for (const i of ings) {
    const ing = isObj(i) ? byId.get(i.id as string) : undefined;
    if (ing?.toTaste) continue;
    if (!isObj(i) || !ing || extra(i, ['id', 'qty', 'unit', 'note']).length || !isNum(i.qty, 0.001, 5000) || (i.note !== undefined && !isText(i.note, 2, 40))) {
      errors.push(`ingredient ${JSON.stringify(i)} ${isObj(i) && !ing ? 'is not in the catalog: use a listed one or add it to "ingredients"' : 'must be { id, qty, unit, note? }'}`);
      ingsOk = false;
    } else if (toBase(ing, i.qty, i.unit as string) === null) {
      errors.push(`"${i.id}" can't be measured in "${i.unit}": use ${[ing.baseUnit, ...Object.keys(ing.conv ?? {})].join(' or ')}`);
      ingsOk = false;
    }
  }
  if (!ingsOk) return { errors, warnings };

  const amounts = (ings as Recipe['ingredients']).map((i) => (byId.get(i.id)!.toTaste ? { id: i.id, qty: 0, unit: 'each' } : i));
  const r = { ...x, servings: 4, ingredients: amounts } as unknown as Recipe, get = (id: string) => byId.get(id)!;
  for (const i of r.ingredients) {
    const ing = get(i.id), base = toBase(ing, i.qty, i.unit)!, where = `${i.qty} ${i.unit} ${i.id}`;
    if (ing.toTaste) continue;
    if (ing.baseUnit === 'tsp') bad(base <= 9, `${where} is too much for 4 (at most 9 tsp)`);
    if (ing.baseUnit === 'tbsp') bad(base <= 10, `${where} is too much for 4 (at most 10 tbsp)`);
    bad((base * ing.kcalPerUnit) / 4 <= 700, `${where} is ${Math.round((base * ing.kcalPerUnit) / 4)} calories a serving on its own`);
  }
  const kcal = kcalOf(r, get), cost = costOf(r, get);
  bad(kcal >= 250 && kcal <= 1100, `works out to ${Math.round(kcal)} calories a serving, must be 250 to 1100: check the amounts, or add the side it is eaten with`);
  if (isNum(x.caloriesPerServing, 1, 5000) && Math.abs(x.caloriesPerServing - kcal) > kcal * 0.25) warnings.push(`says ${x.caloriesPerServing} calories, the ingredients say ${Math.round(kcal)}: an amount may be off`);
  bad(cost >= 0.5 && cost <= 8, `works out to $${cost.toFixed(2)} a serving, must be $0.50 to $8`);

  const animals = r.ingredients.map((i) => get(i.id)).filter((i) => i.animal);
  bad(!(tags.includes('vegetarian') && animals.length), `tagged vegetarian but has ${animals.map((i) => i.id).join(', ')}`);
  if (stepsOk) {
    const names = r.ingredients.map((i) => `${i.id} ${get(i.id).name}`).join(' ') + (r.ingredients.some((i) => i.id === 'drumstick') ? ' chicken' : '');
    for (const [said, has] of MENTIONS) bad(!said.test(text) || has.test(names), `steps mention ${said.source.replace(/\\b/g, '')}, which is not an ingredient`);
    const total = (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0), wait = longestWait(r.steps);
    const ahead = advance.some((a) => isObj(a) && a.type !== 'thaw');
    if (times && !ahead) bad(wait <= total, `a step takes ${wait} minutes but prep plus cook is ${total}`);
    if (/\bovernight\b/i.test(text)) bad(ahead, 'something happens overnight: put it in "advance"');
    const raw = animals.filter((i) => i.aisle === 'meat' && !/bacon|ham|deli|pepperoni|hot dog|smoked|cured/i.test(i.name));
    if (raw.length && !/\b(165|160|145)\b|cooked through|no longer pink|no pink|opaque|flakes?\b|shred|tender|brown/i.test(text)) warnings.push(`steps never say how to tell the ${raw[0].name.toLowerCase()} is done`);
    if (raw.length && !advance.some((a) => isObj(a) && a.type === 'thaw')) warnings.push(`has ${raw[0].name.toLowerCase()} but no thaw step in "advance"`);
  }
  if (errors.length) return { errors, warnings };

  const auto = [...((r.prepMinutes! + r.cookMinutes!) <= 20 ? ['quick'] : []), ...(animals.length ? [] : ['vegetarian'])];
  let hash = 0;
  for (const c of r.id) hash = (hash * 31 + c.charCodeAt(0)) % 360;
  return {
    errors, warnings,
    value: {
      id: r.id, name: r.name, meals: MEALS.filter((m) => r.meals.includes(m)), servings: 4, prepMinutes: r.prepMinutes, cookMinutes: r.cookMinutes,
      caloriesPerServing: Math.round(kcal / 10) * 10, cuisine: r.cuisine, tags: [...own, ...auto], hue: r.hue ?? hash, glyph: r.glyph, sourceUrl: r.sourceUrl ?? null,
      gear: r.gear, ingredients: r.ingredients, advance: r.advance ?? [], steps: r.steps,
    },
  };
}
