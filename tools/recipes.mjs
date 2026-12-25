// Checks and merges recipe batches written to docs/RECIPE-MISSION.md.
//   npm run recipes -- check [files]     says what is wrong, changes nothing
//   npm run recipes -- merge [files]     adds the recipes that pass to src/data, leaves out the rest,
//                                       and moves finished files to recipes-inbox/added/
//   npm run recipes -- mission           refreshes the catalog inside docs/RECIPE-MISSION.md
// Without files it takes every .json in recipes-inbox/.
import fs from 'node:fs';
import path from 'node:path';
import { checkGear, checkIngredient, checkRecipe } from '../src/engine/rules.ts';

const root = path.resolve(import.meta.dirname, '..');
const at = (...p) => path.join(root, ...p);
const read = (n) => JSON.parse(fs.readFileSync(at('src/data', `${n}.json`), 'utf8'));
const lines = (list) => `[\n${list.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`;
const save = { recipes: (x) => `${JSON.stringify(x, null, 2)}\n`, ingredients: lines, gear: lines };

/** Takes { ingredients, gear, recipes } or a bare list of recipes, with or without ```json around it. */
export function parseBatch(text) {
  const bare = text.replace(/^\uFEFF/, '').trim().replace(/^```\w*\s*/, '').replace(/```$/, '');
  const x = JSON.parse(bare);
  const b = Array.isArray(x) ? { recipes: x } : x;
  for (const k of ['ingredients', 'gear', 'recipes']) if (b?.[k] !== undefined && !Array.isArray(b[k])) throw new Error(`"${k}" must be a list`);
  if (!b?.recipes) throw new Error('there is no "recipes" list');
  return { ingredients: b.ingredients ?? [], gear: b.gear ?? [], recipes: b.recipes };
}

/** Adds what passes to `cat`, so later batches are compared with earlier ones. */
export function takeBatch(batch, cat, say = () => {}) {
  const fresh = { ingredients: [], gear: [] }, count = { ok: 0, bad: 0, warned: 0 };
  const report = (what, x, v) => {
    if (!v.errors.length && !v.warnings.length) return;
    say(`  ${v.errors.length ? 'FAIL' : 'look'}  ${what} ${x?.id ?? '(no id)'}`);
    for (const e of v.errors) say(`          ${e}`);
    for (const w of v.warnings) say(`        ? ${w}`);
  };
  for (const [key, check] of [['ingredients', checkIngredient], ['gear', checkGear]]) for (const x of batch[key]) {
    if ([...cat[key], ...fresh[key]].some((y) => y.id === x?.id)) { say(`  note  ${key} ${x.id}: already there, using the one we have`); continue; }
    const v = check(x, { ...cat, [key]: [...cat[key], ...fresh[key]] });
    report(key === 'gear' ? 'gear' : 'ingredient', x, v);
    if (v.value) fresh[key].push(v.value);
  }
  const added = [];
  for (const x of batch.recipes) {
    const v = checkRecipe(x, { recipes: cat.recipes, ingredients: [...cat.ingredients, ...fresh.ingredients], gear: [...cat.gear, ...fresh.gear] });
    report('recipe', x, v);
    if (v.warnings.length) count.warned++;
    if (!v.value) { count.bad++; continue; }
    count.ok++; cat.recipes.push(v.value); added.push(v.value);
  }
  // New ingredients and gear only come along when a recipe that passed needs them.
  for (const key of ['ingredients', 'gear']) for (const x of fresh[key]) if (added.some((r) => r[key].some((y) => y.id === x.id))) cat[key].push(x);
  return { ...count, added };
}

export function catalogText(cat) {
  const out = [];
  const aisles = [...new Set(cat.ingredients.map((i) => i.aisle))];
  out.push('### Ingredients', '', '`id`: name, units it can be measured in, calories per first unit. (animal) = not vegetarian.', '');
  for (const a of aisles) out.push(`**${a}**`, '', ...cat.ingredients.filter((i) => i.aisle === a && !['bloop', 'the-void'].includes(i.id))
    .map((i) => `- \`${i.id}\`: ${i.name}, ${[i.baseUnit, ...Object.keys(i.conv ?? {})].join(' / ')}, ${i.toTaste ? 'to taste (qty 0, unit "each")' : i.kcalPerUnit}${i.animal ? ' (animal)' : ''}`), '');
  out.push('### Gear', '', cat.gear.filter((g) => g.id !== 'interdimensional-pot').map((g) => `\`${g.id}\``).join(', '), '');
  out.push('### Recipes we already have', '');
  const cuisines = [...new Set(cat.recipes.map((r) => r.cuisine))].filter((c) => c !== 'mystery');
  for (const c of cuisines) { const l = cat.recipes.filter((r) => r.cuisine === c); out.push(`- **${c}** (${l.length}): ${l.map((r) => r.name).join('; ')}`); }
  return out.join('\n').replace(/\*\*other\*\*\n\n\n/, '');
}

export const MARK = '<!-- catalog: made by "npm run recipes -- mission", do not edit below -->';
function writeMission(cat) {
  const file = at('docs/RECIPE-MISSION.md'), text = fs.readFileSync(file, 'utf8');
  if (!text.includes(MARK)) throw new Error('the catalog marker is missing from docs/RECIPE-MISSION.md');
  fs.writeFileSync(file, `${text.slice(0, text.indexOf(MARK) + MARK.length)}\n\n${catalogText(cat)}\n`);
}

function main([command, ...args]) {
  const cat = { recipes: read('recipes'), ingredients: read('ingredients'), gear: read('gear') };
  if (command === 'mission') { writeMission(cat); return console.log('docs/RECIPE-MISSION.md is up to date'); }
  if (command !== 'check' && command !== 'merge') { console.log('npm run recipes -- check|merge [files], or mission'); return void (process.exitCode = 1); }
  const inbox = at('recipes-inbox');
  const files = args.length ? args : fs.existsSync(inbox) ? fs.readdirSync(inbox).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(inbox, f)) : [];
  if (!files.length) { console.log('No batches: put .json files in recipes-inbox/'); return void (process.exitCode = 1); }
  const before = { recipes: cat.recipes.length, ingredients: cat.ingredients.length, gear: cat.gear.length };
  let bad = 0;
  const done = [];
  for (const f of files) {
    console.log(`\n${path.basename(f)}`);
    let batch;
    try { batch = parseBatch(fs.readFileSync(f, 'utf8')); } catch (e) { bad++; console.log(`  FAIL  can't read it: ${e.message}`); continue; }
    const r = takeBatch(batch, cat, console.log);
    bad += r.bad;
    if (!r.bad && path.dirname(path.resolve(f)) === inbox) done.push(f);
    console.log(`  ${r.ok} of ${batch.recipes.length} recipes pass${r.warned ? `, ${r.warned} with something to look at` : ''}`);
  }
  const plus = (k) => cat[k].length - before[k];
  if (command === 'merge') {
    for (const k of ['ingredients', 'gear', 'recipes']) if (plus(k)) fs.writeFileSync(at('src/data', `${k}.json`), save[k](cat[k]));
    const readme = at('README.md');
    fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replace(/\*\*\d+ recipes\*\*/, `**${cat.recipes.length} recipes**`));
    writeMission(cat);
    // Out of the way, or the next check calls them duplicates. Batches with something left out stay, to be fixed.
    if (done.length) fs.mkdirSync(path.join(inbox, 'added'), { recursive: true });
    for (const f of done) fs.renameSync(f, path.join(inbox, 'added', path.basename(f)));
  }
  console.log(`\n${command === 'merge' ? 'Added' : 'Would add'} ${plus('recipes')} recipes, ${plus('ingredients')} ingredients, ${plus('gear')} gear. ${bad ? `${bad} left out.` : ''}`);
  if (command === 'check' && bad) process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) main(process.argv.slice(2));
