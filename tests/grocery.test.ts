import test from 'node:test';
import assert from 'node:assert/strict';
import { ingredient, INGREDIENTS } from '../src/engine/catalog.ts';
import { buildGroceryList, choosePurchase } from '../src/engine/grocery.ts';
import type { Cook } from '../src/engine/grocery.ts';
import { formatAmount, fraction, toBase } from '../src/engine/units.ts';

const near = (a: number | null, b: number, tol = 0.01) => assert.ok(a !== null && Math.abs(a - b) <= tol, `${a} is not ${b}`);
const list = (cooks: Cook[], pantry = {}, owned = {}) => buildGroceryList(cooks, { pantry, owned });
const find = (l: ReturnType<typeof list>, id: string) => l.sections.flatMap((s) => s.items).find((i) => i.id === id)!;

test('same unit: 2 eggs + 2 eggs = 4 eggs, with sources', () => {
  const eggs = find(list([{ recipeId: 'meatloaf', servings: 4 }, { recipeId: 'pancakes', servings: 4 }]), 'egg');
  assert.equal(eggs.need, 4);
  assert.equal(eggs.amount, '4');
  assert.deepEqual(eggs.sources, [{ name: 'Meatloaf', amount: '2' }, { name: 'Fluffy Pancakes', amount: '2' }]);
  assert.equal(eggs.purchase.label, '1 half dozen');
  assert.equal(eggs.purchase.leftover, 2);
});

test('same kind, different units: cup + ml', () => near(toBase(ingredient('milk'), 250, 'ml')! + 1, 2.0567));

test('count vs volume or weight uses the catalog', () => {
  near(toBase(ingredient('onion'), 0.5, 'cup'), 0.5);
  near(toBase(ingredient('onion'), 1, 'lb'), 3);
  near(toBase(ingredient('garlic'), 1, 'tbsp'), 3);
  near(toBase(ingredient('cheddar'), 0.5, 'cup'), 2);
});

test('unknown conversion says so instead of guessing', () => assert.equal(toBase(ingredient('egg'), 1, 'cup'), null));

test('things that do not scale', () => {
  const soup = (servings: number) => list([{ recipeId: 'chicken-noodle-soup', servings }]);
  assert.equal(find(soup(4), 'bay-leaf').need, 1);
  assert.equal(find(soup(12), 'bay-leaf').need, 1);
  assert.equal(find(soup(8), 'carrot').need, 6);
  assert.equal(find(list([{ recipeId: 'enchiladas', servings: 4 }, { recipeId: 'lasagna', servings: 8 }]), 'foil').purchase.label, '1 roll');
});

test('fractions are kitchen fractions', () => {
  assert.equal(fraction(1.333), '1⅓');
  assert.equal(fraction(0.5), '½');
  assert.equal(fraction(0.05), '¼');
  assert.equal(fraction(2.98), '3');
  assert.equal(fraction(12.4), '12');
  for (const ing of INGREDIENTS) for (const q of [0.1, 0.77, 1.333, 5.6, 40]) for (const s of ['us', 'metric'] as const) {
    assert.doesNotMatch(formatAmount(ing, q, ing.baseUnit, s), /\d\.\d{3}|NaN|undefined/);
  }
});

test('amounts move to sensible units', () => {
  assert.equal(formatAmount(ingredient('butter'), 8, 'tbsp'), '½ cup');
  assert.equal(formatAmount(ingredient('butter'), 5, 'tbsp'), '5 tbsp');
  assert.equal(formatAmount(ingredient('soy-sauce'), 7, 'tbsp'), '7 tbsp');
  assert.equal(formatAmount(ingredient('spaghetti'), 24, 'oz'), '1½ lb');
  assert.equal(formatAmount(ingredient('chili-powder'), 6, 'tsp'), '2 tbsp');
  assert.equal(formatAmount(ingredient('flour'), 1, 'cup', 'metric'), '125 g');
  assert.equal(formatAmount(ingredient('ground-beef'), 1, 'lb', 'metric'), '455 g');
  assert.equal(formatAmount(ingredient('milk'), 5, 'cup', 'metric'), '1.18 L');
});

test('buying: cheapest packs that cover it', () => {
  assert.equal(choosePurchase(ingredient('egg'), 6).label, '1 half dozen');
  assert.equal(choosePurchase(ingredient('egg'), 8).label, '1 dozen');
  assert.equal(choosePurchase(ingredient('egg'), 14).label, '1 half dozen + 1 dozen');
  assert.equal(choosePurchase(ingredient('cheddar'), 24).label, '1 × 8 oz bag + 1 × 16 oz bag');
  assert.equal(choosePurchase(ingredient('cheddar'), 8.1).label, '1 × 8 oz bag');
  assert.equal(choosePurchase(ingredient('chicken-breast'), 1.6).qty, 1.75);
  assert.equal(choosePurchase(ingredient('onion'), 1.5).qty, 2);
  assert.equal(choosePurchase(ingredient('romaine'), 4.5).label, '5 heads');
  assert.equal(choosePurchase(ingredient('burger-bun'), 12).label, '2 packs of 8');
  assert.equal(choosePurchase(ingredient('bread'), 30).label, '2 loaves');
  assert.equal(choosePurchase(ingredient('celery'), 12).label, '2 bunches');
});

test('every ingredient can be bought, and never less than needed', () => {
  for (const ing of INGREDIENTS.filter((i) => !i.toTaste)) for (const n of [0.1, 1, 3.7, 25, 90]) {
    const p = choosePurchase(ing, n);
    assert.ok(p.qty * 1.035 >= n && Number.isFinite(p.cost), `${ing.id} ${n} -> ${p.qty}`);
  }
});

test('pantry items leave the list and the total, unowned gear shows with its recipe', () => {
  const cooks = [{ recipeId: 'veggie-stir-fry', servings: 4 }];
  const full = list(cooks), less = list(cooks, { rice: true }, { saucepan: true, spatula: true });
  assert.ok(full.total > less.total);
  assert.deepEqual(less.skipped.map((i) => i.id), ['rice']);
  assert.deepEqual(less.missingGear.map((g) => [g.id, g.recipes[0].name]), [['wok', 'Veggie Stir-Fry']]);
});

test('optional gear is never "missing"', () => {
  assert.ok(!list([{ recipeId: 'chicken-parmesan', servings: 4 }]).missingGear.some((g) => g.id === 'mallet'));
});

test('a full week for 12 stays fast', () => {
  const t = performance.now();
  list(Array.from({ length: 21 }, () => ({ recipeId: 'lasagna', servings: 12 })));
  assert.ok(performance.now() - t < 200);
});
