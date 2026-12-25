import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GEAR, INGREDIENTS, RECIPES } from '../src/engine/catalog.ts';
import { checkIngredient, checkRecipe, GLYPH_IDS, longestWait, similarity, TAG_IDS } from '../src/engine/rules.ts';
import type { Catalog } from '../src/engine/rules.ts';
import { CUISINES } from '../src/engine/types.ts';

const read = (f: string) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const mission = read('docs/RECIPE-MISSION.md');
const example = JSON.parse(mission.match(/```json\n([\s\S]*?)```/)![1]);
// Without the example's own things, so this keeps working once they ship.
const cat: Catalog = {
  recipes: RECIPES.filter((r) => r.id !== 'thit-kho'), ingredients: INGREDIENTS.filter((i) => i.id !== 'fish-sauce'), gear: GEAR.filter((g) => g.id !== 'clay-pot'),
};
const fish = checkIngredient(example.ingredients[0], cat).value!;
const full: Catalog = { ...cat, ingredients: [...cat.ingredients, fish], gear: [...cat.gear, example.gear[0]] };
const dish = (change: object = {}) => checkRecipe({ ...example.recipes[0], ...change }, full);
const fails = (change: object, re: RegExp) => assert.match(dish(change).errors.join('\n'), re);
const food = (change: object, re: RegExp) => assert.match(checkIngredient({ ...example.ingredients[0], ...change }, cat).errors.join('\n'), re);

test('every shipped recipe passes the rules for new ones', () => {
  for (const r of RECIPES.filter((x) => x.id !== 'bloop')) assert.deepEqual(checkRecipe(r, { recipes: RECIPES.filter((x) => x !== r), ingredients: INGREDIENTS, gear: GEAR }).errors, [], r.id);
});

test('the example in the mission passes, with calories and tags worked out', () => {
  const v = dish();
  assert.deepEqual(v.errors, []);
  assert.ok(v.value!.caloriesPerServing > 500 && v.value!.caloriesPerServing % 10 === 0);
  assert.ok(!v.value!.tags.includes('vegetarian') && !v.value!.tags.includes('quick'));
  assert.ok(!('source' in fish));
});

test('the mission lists what the rules allow', () => {
  for (const g of GLYPH_IDS) { assert.ok(mission.includes(`\`${g}\``), g); assert.match(read('src/ui/bits.tsx'), new RegExp(`\\n  ${g}: '`)); }
  for (const c of CUISINES.filter((x) => x !== 'mystery')) assert.match(mission.split('What we already have')[0], new RegExp(`${c} \\d`), c);
  for (const t of TAG_IDS.filter((x) => x !== 'fall')) assert.ok(mission.includes(`\`${t}\``), t);
  for (const i of INGREDIENTS.filter((x) => x.aisle !== 'other')) assert.ok(mission.includes(`- \`${i.id}\`: `), `${i.id}: run npm run recipes -- mission`);
});

test('bad recipes are refused', () => {
  const ings = example.recipes[0].ingredients;
  const change = (id: string, patch: object) => ({ ingredients: ings.map((i: { id: string }) => (i.id === id ? { ...i, ...patch } : i)) });
  fails({ name: 'Classic Beef Chili', id: 'x' }, /same dish/);
  fails({ id: RECIPES[0].id }, /already a recipe/);
  fails(change('fish-sauce', { qty: 1, unit: 'cup' }), /too much/);
  fails(change('rice', { unit: 'handful' }), /can't be measured/);
  fails(change('rice', { id: 'unobtainium' }), /not in the catalog/);
  fails(change('rice', { id: 'constructor' }), /not in the catalog/);
  fails(change('pork-shoulder', { qty: 9 }), /calories/);
  fails({ tags: ['vegetarian'] }, /tagged vegetarian/);
  fails({ tags: ['yummy'] }, /unknown tags/);
  fails({ cuisine: 'asian' }, /cuisine/);
  fails({ cookMinutes: 20 }, /a step takes 60/);
  fails({ steps: ['Brown the beef in the pot.', 'Add everything else to it.', 'Serve it over the rice.'] }, /mention beef/);
  fails({ steps: ['<b>Boil</b> the eggs well.', 'Add everything else to it.', 'Serve it over the rice.'] }, /steps must be/);
  fails({ sourceUrl: 'javascript:alert(1)' }, /https/);
  fails({ servings: 6 }, /servings/);
  fails({ surprise: 1 }, /unknown fields/);
  for (const junk of [null, 3, 'x', [], {}, { ingredients: [null], steps: [null], gear: [null], advance: [null] }]) assert.ok(checkRecipe(junk, full).errors.length);
});

test('bad ingredients are refused', () => {
  food({ kcalPerUnit: 600 }, /impossible/);
  food({ animal: undefined }, /not vegetarian/);
  food({ name: 'Scallions' }, /green-onion/);
  food({ name: 'Yellow onion' }, /"onion"/);
  food({ baseUnit: 'splash' }, /baseUnit/);
  food({ buyAs: [{ label: 'jar', qty: 14, price: 400 }] }, /buyAs/);
  food({ source: undefined }, /source/);
  for (const junk of [null, 3, [], {}]) assert.ok(checkIngredient(junk, cat).errors.length);
});

test('similar names', () => {
  assert.equal(similarity('Pad Thaí', 'Easy Pad Thai'), 1);
  assert.equal(similarity('Tomatoes', 'tomato'), 1);
  assert.ok(similarity('Chicken Adobo', 'Chicken Alfredo') < 0.6);
});

test('times in steps: cooking counts, limits do not', () => {
  const wait = (s: string, n: number) => assert.equal(longestWait([s]), n, s);
  wait('Simmer for 2 hours.', 120);
  wait('Simmer for two hours.', 120);
  wait('Simmer half an hour, then rest a minute.', 30);
  wait('Bake 20 to 25 minutes.', 20);
  wait('Let it cook for an hour.', 60);
  wait('Simmer for more than 2 hours.', 120);
  wait("Don't leave them out longer than 2 hours.", 0);
  wait('Don’t leave them out for more than two hours.', 0);
  wait('Never keep it warm longer than 2 hours. Chill it for 30 minutes.', 30);
  wait('Eat within 2 hours.', 0);
  wait("Don't stir. Simmer for 2 hours.", 120);
  wait('Fry no more than 5 minutes.', 0);
});
