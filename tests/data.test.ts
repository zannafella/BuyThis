import test from 'node:test';
import assert from 'node:assert/strict';
import { GEAR, INGREDIENTS, RECIPES, gearItem, ingredient } from '../src/engine/catalog.ts';
import { recipeCost } from '../src/engine/grocery.ts';
import { standardFactor, toBase } from '../src/engine/units.ts';

test('ids are unique', () => {
  for (const list of [GEAR, INGREDIENTS, RECIPES]) assert.equal(new Set(list.map((x) => x.id)).size, list.length);
});

test('at least 100 recipes, and every meal has plenty', () => {
  assert.ok(RECIPES.length >= 100);
  for (const m of ['breakfast', 'lunch', 'dinner'] as const) assert.ok(RECIPES.filter((r) => r.meals.includes(m)).length >= 15, m);
});

test('every recipe points at real gear and ingredients, in units the catalog can merge', () => {
  for (const r of RECIPES) {
    for (const g of r.gear) gearItem(g.id);
    assert.ok(r.ingredients.length && r.steps.length >= 3 && r.meals.length, r.id);
    assert.equal(new Set(r.ingredients.map((i) => i.id)).size, r.ingredients.length, `${r.id} lists something twice`);
    for (const i of r.ingredients) assert.notEqual(toBase(ingredient(i.id), 1, i.unit), null, `${r.id}: ${i.id} in ${i.unit}`);
  }
});

// The "Vanilla extract (1 cup)" guard: nothing absurd ships.
test('sanity caps: no absurd amounts', () => {
  for (const r of RECIPES.filter((x) => !x.joke)) {
    for (const ri of r.ingredients) {
      const ing = ingredient(ri.id);
      const base = toBase(ing, ri.qty, ri.unit)!;
      const where = `${r.id}: ${ri.qty} ${ri.unit} ${ri.id}`;
      assert.ok(ing.toTaste ? base === 0 : base > 0, where);
      const tsp = standardFactor(ing.baseUnit, 'tsp');
      if (ing.baseUnit === 'tsp') assert.ok(base <= 9, where);
      if (ing.baseUnit === 'tbsp') assert.ok(base * tsp! <= 30, where);
      assert.ok((base * ing.kcalPerUnit) / r.servings <= 700, `${where} is ${(base * ing.kcalPerUnit) / r.servings} kcal a serving`);
    }
    assert.ok(r.caloriesPerServing >= 250 && r.caloriesPerServing <= 1100, `${r.id} ${r.caloriesPerServing} kcal`);
    const perServing = recipeCost(r, 4) / 4;
    assert.ok(perServing > 0.5 && perServing < 8, `${r.id} $${perServing}`);
  }
});

test('calories match the ingredients', () => {
  for (const r of RECIPES.filter((x) => !x.joke)) {
    const kcal = r.ingredients.reduce((n, i) => { const g = ingredient(i.id); return n + toBase(g, i.qty, i.unit)! * g.kcalPerUnit; }, 0) / r.servings;
    assert.ok(Math.abs(kcal - r.caloriesPerServing) <= 10, `${r.id}: says ${r.caloriesPerServing}, ingredients say ${Math.round(kcal)}`);
  }
});

test('nothing tagged vegetarian contains meat or fish', () => {
  for (const r of RECIPES.filter((x) => x.tags.includes('vegetarian'))) {
    for (const i of r.ingredients) assert.equal(ingredient(i.id).animal, undefined, `${r.id} has ${i.id}`);
  }
});

test('steps mention only meat that is in the recipe', () => {
  const words: Record<string, string[]> = { chicken: ['chicken'], beef: ['beef', 'steak'], shrimp: ['shrimp'], salmon: ['salmon'], turkey: ['turkey'], bacon: ['bacon'], tofu: ['tofu'] };
  for (const r of RECIPES) for (const [w, names] of Object.entries(words)) {
    if (new RegExp(`\\b${w}\\b`, 'i').test(r.steps.join(' '))) assert.ok(r.ingredients.some((i) => names.some((n) => ingredient(i.id).name.toLowerCase().includes(n)) || (w === 'chicken' && i.id === 'drumstick')), `${r.id} mentions ${w}`);
  }
});

test('jokes: labelled, and even their calories add up', () => {
  assert.deepEqual(RECIPES.filter((r) => r.joke).map((r) => r.id), ['bloop', 'hot-choco-best-edition', 'hot-spaghetti']);
  for (const r of RECIPES.filter((x) => x.joke && x.id !== 'bloop')) {
    const kcal = r.ingredients.reduce((n, i) => { const g = ingredient(i.id); return n + toBase(g, i.qty, i.unit)! * g.kcalPerUnit; }, 0) / r.servings;
    assert.equal(Math.round(kcal), r.caloriesPerServing, r.id);
  }
});
