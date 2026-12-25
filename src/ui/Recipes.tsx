import { Fragment } from 'preact';
import { gearItem, ingredient, recipe, RECIPES } from '../engine/catalog.ts';
import { DOW, duration, nightsBefore, weekday } from '../engine/dates.ts';
import { recipeCost, scaled } from '../engine/grocery.ts';
import { filterRecipes, NO_FILTERS } from '../engine/pick.ts';
import type { Filters } from '../engine/pick.ts';
import { totalMinutes } from '../engine/plan.ts';
import type { Cuisine, Meal, Recipe } from '../engine/types.ts';
import { CUISINES, MEAL_LABEL } from '../engine/types.ts';
import { formatAmount } from '../engine/units.ts';
import { derived, getState, isPicked, pickForMe, putSlot, set, setServings, tab, toggleIn, toggleRecipe, usedIds } from '../store.ts';
import { Chip, Glyph, Header, Icon, Scroll, Segments, Stepper, tile } from './bits.tsx';
import { back, go, goRecipe, setUi, ui } from './nav.ts';
import type { Route } from './nav.ts';

export const tagLabel = (t: string) => (t[0].toUpperCase() + t.slice(1)).replace(/-/g, ' ').replace('Bbq', 'BBQ');
export const priceLabel = (r: Recipe, servings: number) => { const c = recipeCost(r, servings); return c ? `$${Math.max(1, Math.round(c))}` : 'Free'; };
const TAGS = ['quick', 'vegetarian', 'healthy', 'comfort', 'one-pot', 'sheet-pan', 'make-ahead', 'no-cook', 'spicy', 'seafood'];
const cuisineLabel = (c: Cuisine) => (c === 'mystery' ? 'Origin unknown' : c.split('-').map(tagLabel).join(' '));
const styles = (r: Recipe) => [cuisineLabel(r.cuisine), ...r.tags.map(tagLabel)];

const JokeBadge = () => <span class="badge joke">Not a real recipe</span>;

export function Facts({ r, servings }: { r: Recipe; servings: number }) {
  return <span class="facts"><span>{duration(totalMinutes(r))}</span><span>{r.caloriesPerServing} cal</span><b>{priceLabel(r, servings)}</b></span>;
}

// The browser ignores autofocus once something else has focus, like the button that opened the box.
// Only when opening: coming back from a recipe shouldn't pop up the keyboard.
let opening = false;
const focusIfOpening = (el: HTMLInputElement | null) => { if (el && opening) el.focus(); opening = false; };

export function Browse() {
  const s = getState(), meal = tab(), { meals } = derived(), f = ui.filters;
  const list = filterRecipes(meal, f, s.servings);
  const setF = (patch: Partial<Filters>) => { ui.scroll.recipes = 0; setUi({ filters: { ...f, ...patch } }); };
  const active = [f.price, f.time, f.cal, f.tag].filter(Boolean).length;
  const total = meals.reduce((n, m) => n + usedIds(m).length, 0);
  const picked = new Set(usedIds(meal));
  const byCuisine = f.sort === 'cuisine' || !!f.cuisine;
  const others = byCuisine ? filterRecipes(meal, { ...f, cuisine: '' }, s.servings) : [];
  const group = <K extends 'price' | 'time' | 'cal'>(label: string, key: K, opts: [number, string][]) => (
    <div><h3>{label}</h3><div class="chips">{opts.map(([v, t]) => <Chip key={v} on={f[key] === v} onClick={() => setF({ [key]: v })}>{t}</Chip>)}</div></div>
  );
  return (
    <>
      <header>
        <Header title="Recipes">
          <button class="square" aria-label="Search recipes" aria-expanded={ui.searchOpen} onClick={() => { if (ui.searchOpen) ui.filters = { ...f, query: '' }; opening = !ui.searchOpen; setUi({ searchOpen: !ui.searchOpen }); }}>
            <Icon name={ui.searchOpen ? 'close' : 'search'} />
          </button>
        </Header>
        {ui.searchOpen && (
          <input class="search" type="search" placeholder="Name, ingredient or style" aria-label="Search recipes" ref={focusIfOpening} value={f.query} onInput={(e) => setF({ query: e.currentTarget.value })} />
        )}
        {meals.length > 1 && (
          <Segments label="Meal" value={meal} pick={(m: Meal) => { ui.scroll.recipes = 0; set({ mealTab: m }); }}
            options={meals.map((m) => [m, MEAL_LABEL[m] + (usedIds(m).length ? ` (${usedIds(m).length})` : '')])} />
        )}
        <div class="row">
          <Stepper value={s.servings} set={setServings} />
          <button class="primary pick" onClick={() => pickForMe(f)}><Icon name="dice" size={18} />Pick for Me</button>
        </div>
      </header>
      <Scroll id="recipes" class="recipes">
        <div class="chips wide">
          <Chip on={ui.filtersOpen || active > 0} onClick={() => setUi({ filtersOpen: !ui.filtersOpen })}><Icon name="filter" size={15} />{active ? `Filters · ${active}` : 'Filters'}</Chip>
          <span class="muted small">Sort</span>
          {([['price', 'Price'], ['time', 'Time'], ['cal', 'Calories']] as const).map(([v, t]) => <Chip key={v} on={f.sort === v} onClick={() => setF({ sort: f.sort === v ? '' : v })}>{t}</Chip>)}
          <Chip on={byCuisine} onClick={() => setF(byCuisine ? { cuisine: '', sort: f.sort === 'cuisine' ? '' : f.sort } : { sort: 'cuisine' })}>Cuisine</Chip>
        </div>
        {byCuisine && (
          <div class="chips wide jump" role="group" aria-label="Cuisine">
            <Chip on={!f.cuisine} onClick={() => setF({ cuisine: '' })}>All</Chip>
            {CUISINES.filter((c) => c === f.cuisine || others.some((r) => r.cuisine === c)).map((c) => (
              <Chip key={c} on={f.cuisine === c} onClick={() => setF({ cuisine: f.cuisine === c ? '' : c })}>{cuisineLabel(c)} <span class="n">{others.filter((r) => r.cuisine === c).length}</span></Chip>
            ))}
          </div>
        )}
        {ui.filtersOpen && (
          <div class="card filters wide">
            {group(`Max price (for ${s.servings})`, 'price', [[0, 'Any'], [6, '$6'], [10, '$10'], [15, '$15']])}
            {group('Max time', 'time', [[0, 'Any'], [20, '20 min'], [30, '30 min'], [60, '1 hr']])}
            {group('Max calories per serving', 'cal', [[0, 'Any'], [450, '450'], [550, '550'], [650, '650']])}
            <div><h3>Style</h3><div class="chips">{TAGS.map((t) => <Chip key={t} on={f.tag === t} onClick={() => setF({ tag: f.tag === t ? '' : t })}>{tagLabel(t)}</Chip>)}</div></div>
          </div>
        )}
        <p class="muted small wide">
          {list.length} {MEAL_LABEL[meal].toLowerCase()} recipe{list.length === 1 ? '' : 's'}{active || f.query || f.cuisine ? ' match' + (list.length === 1 ? 'es' : '') : ''}
          {f.sort && f.sort !== 'cuisine' && `, ${{ price: 'cheapest', time: 'fastest', cal: 'lightest' }[f.sort]} first`}
        </p>
        {list.map((r, i) => {
          const on = picked.has(r.id);
          const first = f.sort === 'cuisine' && !f.cuisine && r.cuisine !== list[i - 1]?.cuisine;
          return (
            <Fragment key={r.id}>
            {first && <h2 class="wide group">{cuisineLabel(r.cuisine)}</h2>}
            <article class={`card recipe${on ? ' on' : ''}`}>
              <button class="open" aria-label={`Open ${r.name}`} onClick={() => goRecipe(r.id)}>
                <span class="tile" style={tile(r)}><Glyph r={r} size={44} /></span>
                <span class="text"><strong>{r.name}</strong>{r.joke ? <JokeBadge /> : <span class="muted tiny">{styles(r).slice(0, 3).join(' · ')}</span>}<Facts r={r} servings={s.servings} /></span>
              </button>
              <button class={`add${on ? ' on' : ''}`} aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${r.name} ${on ? 'from' : 'to'} ${MEAL_LABEL[meal].toLowerCase()}`} onClick={() => toggleRecipe(r.id, meal)}>
                <Icon name={on ? 'check' : 'plus'} width={2.5} />
              </button>
            </article>
            </Fragment>
          );
        })}
        {!list.length && (
          <div class="empty wide">
            <p>Nothing fits {f.query && !active ? `“${f.query}”` : 'those filters'}.<br />Loosen {f.query && !active ? 'it' : 'one'} up.</p>
            <button class="plain" onClick={() => setF({ ...NO_FILTERS, sort: f.sort })}>Clear everything</button>
          </div>
        )}
      </Scroll>
      {total > 0 && <footer><button class="solid split" onClick={() => go('week')}><span>{total} picked</span><span>Arrange week →</span></button></footer>}
    </>
  );
}

export function Detail({ route }: { route: Route }) {
  const s = getState(), { meals, planned } = derived();
  const r = recipe(RECIPES.some((x) => x.id === route.id) ? route.id! : RECIPES[0].id);
  // Opened from a day in the week: servings belong to that day.
  const slot = route.date && route.meal ? s.plan[route.date]?.[route.meal] : undefined;
  const here = slot?.kind === 'recipe' && slot.id === r.id ? { date: route.date!, meal: route.meal!, slot } : null;
  const own = here ? here.slot.servings ?? s.servings : s.servings;
  const cooking = here ? planned.find((p) => p.date === here.date && p.meal === here.meal)?.servings ?? own : own;
  const t = tab();
  const meal = here?.meal ?? (r.meals.includes(t) ? t : meals.find((m) => r.meals.includes(m)));
  const on = !!here || (!!meal && isPicked(r.id, meal));
  const mealName = meal && MEAL_LABEL[meal].toLowerCase();
  return (
    <>
      <Scroll id={`recipe/${r.id}`} class="detail">
        <div class="hero tile" style={tile(r)}>
          <Glyph r={r} size={128} width={1.4} />
          <button class="round" aria-label="Back" onClick={back}><Icon name="back" width={2.4} /></button>
        </div>
        <div class="body">
          <div class="head">
            <h1>{r.name}</h1>
            <p class="muted">{styles(r).join(' · ')}</p>
            {r.joke && <div class="note"><JokeBadge />It’s a joke. Please don’t actually make it.</div>}
            <dl class="stats">
              <div><dt>Time</dt><dd>{duration(totalMinutes(r))}</dd></div>
              <div><dt>Cal / serving</dt><dd>{r.caloriesPerServing}</dd></div>
              <div><dt>Est. price</dt><dd>{priceLabel(r, cooking)}</dd></div>
            </dl>
            <Stepper value={own} label={here ? `${DOW[weekday(here.date)]} ${mealName} for` : 'Serving for'}
              set={(n) => (here ? putSlot(here.date, here.meal, { ...here.slot, servings: Math.min(12, Math.max(1, n)) }) : setServings(n))} />
            {cooking > own && <p class="muted small">Amounts are for {cooking}: {cooking - own} more for your leftovers.</p>}
            {r.advance.length > 0 && <p class="note">{r.advance.map((a) => `${a.text} ${['', 'the night before', 'two nights before'][nightsBefore(a.hoursBefore)] || `${a.hoursBefore} hours ahead`}.`).join(' ')}</p>}
          </div>
          <section class="ings">
            <h2>Ingredients</h2>
            <ul class="card lines">
              {r.ingredients.map((ri) => {
                const ing = ingredient(ri.id), has = !!s.pantry[ing.id];
                return <li key={ing.id}><span>{ing.name}</span><b class={has ? 'muted' : ''}>{formatAmount(ing, scaled(ing, ri.qty, r, cooking), ri.unit, s.units)}{has && ' · in pantry'}</b></li>;
              })}
            </ul>
            <h2>What you’ll need</h2>
            {r.gear.length ? (
              <ul class="card lines">
                {r.gear.map((g) => (
                  <li key={g.id}><span>{gearItem(g.id).name}</span>
                    <button class={`badge${s.owned[g.id] || g.optional ? '' : ' miss'}`} aria-pressed={!!s.owned[g.id]} onClick={() => toggleIn('owned', g.id)}>{s.owned[g.id] ? 'You have it' : g.optional ? 'Optional' : 'Missing'}</button>
                  </li>
                ))}
              </ul>
            ) : <p class="muted">Nothing but a {/\bknife\b/.test(r.steps.join(' ')) ? 'knife' : 'spoon'}.</p>}
          </section>
          <section class="steps">
            <h2>Instructions</h2>
            <ol>{r.steps.map((text, i) => <Step key={i} id={`${r.id}/${i}`} n={i + 1} text={text} />)}</ol>
            <label class="check"><input type="checkbox" checked={!!s.blocked[r.id]} onChange={() => toggleIn('blocked', r.id)} />Never suggest this in Pick for Me</label>
            {r.sourceUrl && <a href={r.sourceUrl} target="_blank" rel="noreferrer">Source</a>}
          </section>
        </div>
      </Scroll>
      <footer>
        {here ? <button class="solid" onClick={() => go('week')}>Back to your week</button>
          : meal ? <button class={on ? 'outline' : 'primary'} onClick={() => toggleRecipe(r.id, meal)}>{on ? 'Remove from' : 'Add to'} {mealName}</button>
            : <button class="outline" disabled>{r.meals.map((m) => MEAL_LABEL[m]).join(' or ')} only. Turn that on in Settings</button>}
      </footer>
    </>
  );
}

/** Tap a step to cross it off while cooking. */
function Step({ id, n, text }: { id: string; n: number; text: string }) {
  const done = !!ui.open[`step ${id}`];
  return (
    <li><button class={done ? 'done' : ''} aria-pressed={done} onClick={() => setUi({ open: { ...ui.open, [`step ${id}`]: !done } })}>
      <span class="num">{done ? <Icon name="check" size={14} width={3} /> : n}</span><span>{text.split('*').map((t, i) => (i % 2 ? <em key={i}>{t}</em> : t))}</span>
    </button></li>
  );
}
