import { useState } from 'preact/hooks';
import { ingredient } from '../engine/catalog.ts';
import { rangeLabel } from '../engine/dates.ts';
import type { GroceryItem } from '../engine/grocery.ts';
import { money } from '../engine/grocery.ts';
import { formatAmount } from '../engine/units.ts';
import { canShare, copyText, saveFile, shareText } from '../platform.ts';
import { addExtra, boughtAmount, derived, flash, getState, grandTotal, isChecked, outputText, set, swapForGear, toggleCheck, toggleIn, totalLine, totals, visibleExtras } from '../store.ts';
import { Box, Header, Icon, Scroll } from './bits.tsx';
import { go, setUi, ui } from './nav.ts';

const dollars = (n: number) => `$${Math.round(n)}`;

function buyNote(item: GroceryItem): string {
  const s = getState(), ing = ingredient(item.id), p = item.purchase;
  const parts = p.label && p.label !== item.amount ? [`buy ${p.label}`] : [];
  // A mostly full bottle of soy sauce isn't a leftover worth planning around; half a bag of slaw is.
  if (p.label && !ing.staple && !ing.consumable && p.leftover > p.qty * 0.15) parts.push(`${formatAmount(ing, ing.baseUnit === 'each' ? Math.floor(p.leftover + 0.01) : p.leftover, ing.baseUnit, s.units)} left over`);
  const had = boughtAmount(item.id);
  if (had !== undefined && !isChecked(item.id)) parts.push('you need more than when you ticked it');
  return parts.join(' · ');
}

function Item({ item }: { item: GroceryItem }) {
  const done = isChecked(item.id), open = !!ui.open[item.id], note = buyNote(item);
  return (
    <li class={done ? 'done' : ''}>
      <div class="item">
        <button class="tick" role="checkbox" aria-checked={done} aria-label={`Got ${item.name}`} onClick={() => toggleCheck(item.id, item.need)}><Box on={done} /></button>
        <button class="main" aria-expanded={open} onClick={() => setUi({ open: { ...ui.open, [item.id]: !open } })}>
          <span class="text"><span class="name">{item.name}</span>{note && <span class="buy">{note}</span>}</span>
          <span class="amount"><b>{item.amount}</b><span class="muted tiny">{item.purchase.cost ? `≈ ${money(Math.round(item.purchase.cost * 10) / 10)}` : 'free'}</span></span>
        </button>
      </div>
      {open && (
        <div class="more">
          <p class="muted small">For {item.sources.map((x) => (x.amount === 'to taste' ? x.name : `${x.name} (${x.amount})`)).join(', ')}</p>
          <button class="chip" onClick={() => { toggleIn('pantry', item.id); flash(`${item.name} moved to your pantry`, () => toggleIn('pantry', item.id)); }}>I keep this stocked: move to Pantry</button>
        </div>
      )}
    </li>
  );
}

export function List() {
  const s = getState(), { days, list, period } = derived(), t = totals(), extras = visibleExtras();
  const items = list.sections.flatMap((x) => x.items), got = items.filter((i) => isChecked(i.id)).length + extras.filter((e) => e.done).length;
  const empty = !list.meals && !extras.length;
  const save = async (ext: 'md' | 'txt') => {
    const m = await saveFile(`BuyThis-list-${days[0] ?? period}.${ext}`, outputText(ext === 'md'), ext === 'md' ? 'text/markdown' : 'text/plain');
    if (m) flash(m);
  };
  return (
    <>
      <header>
        <Header title="Your Grocery List" />
        <div><p class="muted small">{rangeLabel(days)} · {list.meals} meal{list.meals === 1 ? '' : 's'} to cook{got > 0 && ` · ${got} of ${items.length + extras.length} in the cart`}</p>
          <p class="total">{totalLine()}</p></div>
      </header>
      <Scroll id="list" class="grocery">
        <div class="cols">
        {!list.meals && <div class="empty"><p>No meals on the calendar yet.</p><button class="solid" onClick={() => go('week')}>Arrange your week</button></div>}
        {list.missingGear.length > 0 && (
          <section class="gear">
            <h2>Gear you’re missing</h2>
            {list.missingGear.map((g) => (
              <div key={g.id} class="line">
                <div><strong>{g.name}</strong><p class="muted tiny">for {g.recipes.map((r) => r.name).join(', ')}</p></div>
                <div class="chips">
                  <button class="chip" onClick={() => { toggleIn('owned', g.id); flash(`${g.name} added to your kitchen`, () => toggleIn('owned', g.id)); }}>I own it</button>
                  {g.recipes.length === 1 && <button class="chip" aria-label={`Swap ${g.recipes[0].name} for something else`} onClick={() => swapForGear(g.recipes[0].id)}>Swap recipe</button>}
                </div>
              </div>
            ))}
            <p class="muted tiny">Not counted in the total.</p>
          </section>
        )}
        {list.sections.map((sec) => (
          <section key={sec.id} class={sec.items.length > 6 ? 'long' : ''}>
            <h2>{sec.name}</h2>
            <ul class="card">{[...sec.items].sort((a, b) => Number(isChecked(a.id)) - Number(isChecked(b.id))).map((i) => <Item key={i.id} item={i} />)}</ul>
          </section>
        ))}
        <Extras />
        {list.skipped.length > 0 && (
          <section class="skipped">
            <button class="line" aria-expanded={ui.skippedOpen} onClick={() => setUi({ skippedOpen: !ui.skippedOpen })}><h2>Check you have ({list.skipped.length})</h2><span class="muted small">{ui.skippedOpen ? 'Hide' : 'Show'}</span></button>
            {ui.skippedOpen && <><p class="muted tiny">In your pantry, so left off the list. Running low? Tap one to put it back.</p>
              <div class="chips">{list.skipped.map((i) => <button key={i.id} class="chip" aria-label={`Put ${i.name} back on the list`} onClick={() => { toggleIn('pantry', i.id); flash(`${i.name} is back on the list`, () => toggleIn('pantry', i.id)); }}>{i.name} <span class="muted">{i.amount}</span></button>)}</div></>}
          </section>
        )}
        </div>
        {!empty && (
          <section class="card sum">
            <div class="line"><span>Food</span><span>{dollars(t.meals)}</span></div>
            <div class="line"><span>Snacks & extras</span><span>{money(t.extras)}</span></div>
            <div class="line"><h2>Est. total</h2><b>{grandTotal()}</b></div>
          </section>
        )}
        {list.meals > 0 && <p class="muted tiny fine">Prices are rough US averages for whole packs, not live store prices. Tax not included.</p>}
      </Scroll>
      <footer class="row">
        <button class="solid" disabled={empty} onClick={async () => flash((await copyText(outputText(false))) ? 'Copied to clipboard' : 'Couldn’t copy. Try Save .txt')}>Copy</button>
        {canShare && <button class="outline" disabled={empty} onClick={() => shareText(outputText(false), s.output.title ? 'BuyThis grocery list' : undefined)}>Share</button>}
        <button class="outline" disabled={empty} onClick={() => save('md')}>Save .md</button>
        <button class="outline" disabled={empty} onClick={() => save('txt')}>Save .txt</button>
      </footer>
    </>
  );
}

function Extras() {
  const s = getState(), { period } = derived(), { spent } = totals(), extras = visibleExtras();
  const [name, setName] = useState(''), [price, setPrice] = useState('');
  const over = s.budgetOn && spent > s.budget;
  const add = (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return flash('Give it a name first');
    addExtra(name.trim(), Math.max(0, parseFloat(price) || 0));
    setName(''); setPrice('');
  };
  return (
    <section class="card extras">
      <div class="line"><h2>Snacks & extras</h2><b class={over ? 'accent' : ''}>{money(spent)}{s.budgetOn && ` of ${money(s.budget)}`}{over && ' · over'}</b></div>
      {s.budgetOn && <div class="bar"><div class={over ? 'over' : ''} style={{ width: `${s.budget ? Math.min(100, (spent / s.budget) * 100) : spent ? 100 : 0}%` }} /></div>}
      {extras.map((x) => (
        <div key={x.id} class={`item${x.done ? ' done' : ''}`}>
          <button class="tick" role="checkbox" aria-checked={!!x.done} aria-label={`Got ${x.name}`} onClick={() => set({ extras: s.extras.map((e) => (e.id === x.id ? { ...e, done: e.done ? null : period } : e)) })}><Box on={!!x.done} /></button>
          <span class="name grow">{x.name}</span><b>{x.price ? money(x.price) : ''}</b>
          <button class="x" aria-label={`Remove ${x.name}`} onClick={() => { const old = s.extras; set({ extras: old.filter((e) => e.id !== x.id) }); flash(`${x.name} removed`, () => set({ extras: old })); }}><Icon name="close" size={16} /></button>
        </div>
      ))}
      <form class="row" onSubmit={add}>
        <input type="text" placeholder="Chips, toilet paper…" aria-label="Name" maxLength={60} value={name} onInput={(e) => setName(e.currentTarget.value)} />
        <input class="price" type="number" inputMode="decimal" placeholder="$" aria-label="Price in dollars" min="0" step="any" value={price} onInput={(e) => setPrice(e.currentTarget.value)} />
        <button class="solid square" aria-label="Add"><Icon name="plus" size={18} /></button>
      </form>
      {s.budgetOn && <p class="muted tiny">The full budget counts toward your total, spent or not. Change it in Settings.</p>}
    </section>
  );
}
