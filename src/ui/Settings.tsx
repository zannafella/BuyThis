import { useEffect, useState } from 'preact/hooks';
import { GEAR, INGREDIENTS, RECIPES } from '../engine/catalog.ts';
import { clock, DOW_LONG, hhmm, parseTime } from '../engine/dates.ts';
import type { ListOutput } from '../engine/exports.ts';
import type { Meal } from '../engine/types.ts';
import { MEALS, MEAL_LABEL } from '../engine/types.ts';
import { askNotifications, isApp, saveFile } from '../platform.ts';
import { flash, getState, replaceState, set, outputText, setReminders, toggleIn, toggleMeal } from '../store.ts';
import { Chip, Header, Scroll, Segments, Switch } from './bits.tsx';
import { go, setUi, ui } from './nav.ts';

export function TimeInput({ value, set: save, label }: { value: number; set: (m: number) => void; label: string }) {
  return <input type="time" aria-label={label} value={hhmm(value)} onChange={(e) => { const m = parseTime(e.currentTarget.value); if (m !== null) save(m); }} />;
}
export const setTime = (m: Meal, minutes: number) => setReminders({ times: { ...getState().reminders.times, [m]: minutes } });

export function KitchenChips() {
  const s = getState();
  return <div class="chips">{GEAR.filter((g) => g.id !== 'interdimensional-pot' || s.owned[g.id] || !s.blocked.bloop).map((g) => <Chip key={g.id} on={!!s.owned[g.id]} onClick={() => toggleIn('owned', g.id)}>{g.name}</Chip>)}</div>;
}
export function PantryChips() {
  const s = getState();
  const list = INGREDIENTS.filter((i) => i.staple || s.pantry[i.id]).sort((a, b) => a.name.localeCompare(b.name));
  return <div class="chips">{list.map((i) => <Chip key={i.id} on={!!s.pantry[i.id]} onClick={() => toggleIn('pantry', i.id)}>{i.name}</Chip>)}</div>;
}

const SECTIONS = [['set-meals', 'Meals & times'], ['set-kitchen', 'My Kitchen'], ['set-snacks', 'Snack budget'], ['set-output', 'List output'], ['set-remind', 'Reminders'], ['set-pantry', 'Pantry'], ['set-block', 'Blacklist'], ['set-display', 'Display'], ['set-data', 'Your data']];

export function Settings() {
  const s = getState(), r = s.reminders;
  const [apk, setApk] = useState(false), [query, setQuery] = useState('');
  useEffect(() => { if (!isApp) fetch('BuyThis.apk', { method: 'HEAD' }).then((x) => setApk(x.ok && !/html/.test(x.headers.get('content-type') ?? ''))).catch(() => {}); }, []);
  // Only on the PC that hosts it: "localhost" in its address bar is no use on a phone.
  const [phone, setPhone] = useState('');
  useEffect(() => { if (!isApp && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) fetch('phone.json').then((x) => x.json()).then((x) => setPhone(String(x?.[0] ?? ''))).catch(() => {}); }, []);
  const example = MEALS.filter((m) => s.meals[m]).at(-1)!;
  const line = (title: string, sub: string, on: boolean, toggle: () => void) => (
    <div class="line"><div><strong>{title}</strong><p class="muted small">{sub}</p></div><Switch on={on} label={title} toggle={toggle} /></div>
  );
  const out = (key: keyof ListOutput, title: string, sub: string) => line(title, sub, s.output[key], () => set({ output: { ...s.output, [key]: !s.output[key] } }));
  const blocked = RECIPES.filter((x) => (query ? x.name.toLowerCase().includes(query.toLowerCase()) : s.blocked[x.id])).slice(0, 12);
  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data?.app !== 'BuyThis' || !data.state) throw new Error('not a backup');
      const old = getState();
      replaceState(data.state);
      flash('Backup restored', () => replaceState(old));
    } catch { flash('That isn’t a BuyThis backup'); }
  };
  return (
    <>
      <header>
        <Header title="Settings" />
        <div class="chips jump" role="group" aria-label="Jump to">{SECTIONS.map(([id, label]) => <button key={id} class="chip" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })}>{label}</button>)}</div>
      </header>
      <Scroll id="settings" class="settings">
        {phone && (
          <section id="set-phone">
            <h2>On your phone</h2>
            <div class="card pad"><p class="address">{phone}</p><p class="muted small">Type this into the browser of any device on the same Wi-Fi. “localhost” only works on this computer.</p></div>
          </section>
        )}
        <section id="set-meals">
          <h2>Meals to plan</h2>
          <div class="card">{MEALS.map((m) => (
            <div key={m} class="line"><strong>{MEAL_LABEL[m]}</strong><span class="grow" />{s.meals[m] && <TimeInput label={`${MEAL_LABEL[m]} time`} value={r.times[m]} set={(v) => setTime(m, v)} />}<Switch on={s.meals[m]} label={`Plan ${MEAL_LABEL[m].toLowerCase()}`} toggle={() => toggleMeal(m)} /></div>
          ))}</div>
          <p class="muted small">Type any time you like. Eating at 10:30 PM is between you and your stomach.</p>
        </section>
        <section id="set-kitchen"><h2>My Kitchen</h2><p class="muted small">Tap the gear you own. Only the rest shows up on your list.</p><div class="card pad"><KitchenChips /></div></section>
        <section id="set-snacks">
          <h2>Snack budget</h2>
          <div class="card">
            {line('Count a snack budget', 'Chips, drinks, whatever. Added to your weekly total.', s.budgetOn, () => set({ budgetOn: !s.budgetOn }))}
            {s.budgetOn && <div class="line"><strong>Per week</strong><span class="grow" /><label class="dollars">$<input type="number" inputMode="decimal" min="0" step="1" aria-label="Weekly snack budget in dollars" value={s.budget} onChange={(e) => set({ budget: Math.max(0, parseFloat(e.currentTarget.value) || 0) })} /></label></div>}
          </div>
        </section>
        <section id="set-output">
          <h2>List output</h2>
          <p class="muted small">What Copy, Share and Save put in your list.</p>
          <div class="card">
            {out('title', 'Title', '“BuyThis grocery list” and the dates')}
            {out('gear', 'Gear you’re missing', 'What to buy or borrow, and for which recipe')}
            {out('packs', 'What to buy', 'Pack sizes, like “buy 1 × 1 lb box”')}
            {out('have', 'Check you have', 'Pantry items your recipes use')}
            {out('total', 'Total price', 'The estimate, on the last line')}
          </div>
          <details class="card preview"><summary>Preview</summary><pre>{outputText(false)}</pre></details>
        </section>
        <section id="set-remind">
          <h2>Remind me</h2>
          <div class="card">
            {!ui.notify && (isApp || window.isSecureContext) && <div class="line"><div><strong>Notifications are off</strong><p class="muted small">{isApp ? 'BuyThis needs permission to ping you' : 'Works while this page is open'}</p></div>
              <button class="chip on" onClick={async () => { const ok = await askNotifications(); setUi({ notify: ok }); if (!ok) flash(isApp ? 'Turn them on in Android’s app settings' : 'Your browser said no'); }}>Allow</button></div>}
            {line('Cooking reminders', 'Ping me when it’s time to start', r.cook, () => setReminders({ cook: !r.cook }))}
            <div class="line"><div><strong>Extra heads-up</strong><p class="muted small">On top of the recipe’s total time</p></div>
              <div class="chips">{[0, 10, 15, 30].map((v) => <Chip key={v} on={r.buffer === v} onClick={() => setReminders({ buffer: v })}>{v ? `+${v} min` : 'None'}</Chip>)}</div></div>
            {line('Prep reminders', 'Thaw the meat the night before at 8 PM, start marinades', r.advance, () => setReminders({ advance: !r.advance }))}
            {line('NIP nudge', '3 PM “what’s for dinner?” on days with nothing planned', r.nip, () => setReminders({ nip: !r.nip }))}
            {line('Shopping day', 'Opens your list', r.shop.on, () => setReminders({ shop: { ...r.shop, on: !r.shop.on } }))}
            {r.shop.on && <div class="line"><select aria-label="Shopping day" value={r.shop.weekday} onChange={(e) => setReminders({ shop: { ...r.shop, weekday: Number(e.currentTarget.value) } })}>{DOW_LONG.map((d, i) => <option key={d} value={i}>{d}</option>)}</select><span class="grow" />
              <TimeInput label="Shopping time" value={r.shop.time} set={(time) => setReminders({ shop: { ...r.shop, time } })} /></div>}
          </div>
          <p class="muted small">Example: a 30-minute recipe with {MEAL_LABEL[example].toLowerCase()} at {clock(r.times[example])} pings you at {clock(r.times[example] - 30 - r.buffer)}.</p>
        </section>
        <section id="set-pantry"><h2>Pantry</h2><p class="muted small">Stuff you keep stocked. It’s left off your grocery list.</p><div class="card pad"><PantryChips /></div></section>
        <section id="set-block">
          <h2>Pick for Me blacklist</h2>
          <p class="muted small">Pick for Me will never suggest these.</p>
          <div class="card">
            <div class="line"><input class="search" type="search" placeholder="Find a recipe to block" aria-label="Find a recipe to block" value={query} onInput={(e) => setQuery(e.currentTarget.value)} /></div>
            {blocked.map((x) => <div key={x.id} class="line"><span class={s.blocked[x.id] ? 'struck' : ''}>{x.name}</span><Switch on={!!s.blocked[x.id]} label={`Never pick ${x.name}`} toggle={() => toggleIn('blocked', x.id)} /></div>)}
          </div>
        </section>
        <section id="set-display">
          <h2>Display</h2>
          <Segments label="Theme" value={s.theme} pick={(theme) => set({ theme })} options={[['system', 'Match device'], ['light', 'Light'], ['dark', 'Dark']]} />
          <Segments label="Units" value={s.units} pick={(units) => set({ units })} options={[['us', 'Cups & pounds'], ['metric', 'Metric']]} />
          <Segments label="Week starts on" value={s.weekStartsOn} pick={(d) => set({ weekStartsOn: d as 0 | 1, modeWeek: '' })} options={[[1, 'Week starts Monday'], [0, 'Sunday']]} />
        </section>
        <section id="set-data">
          <h2>Your data</h2>
          <p class="muted small">Everything stays on this {isApp ? 'phone' : 'browser'}: no account, nothing uploaded. Use a backup to move it to another device.</p>
          <div class="row">
            <button class="outline" onClick={async () => { const m = await saveFile('BuyThis-backup.json', JSON.stringify({ app: 'BuyThis', version: 1, state: getState() }), 'application/json'); if (m) flash(m); }}>Save a backup</button>
            <label class="outline file" tabIndex={0}>Restore<input type="file" accept=".json,application/json" onChange={(e) => { void restore(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} /></label>
          </div>
          {apk && <a class="outline" href="BuyThis.apk" download>Get the Android app (.apk)</a>}
        </section>
        <section>
          <p class="muted small">Calories and prices are estimates worked out from the ingredients. Prices are rough US averages. <a href="licenses.txt" target="_blank">Open source licenses</a></p>
          <button class="plain" onClick={() => go('intro')}>Replay intro</button>
        </section>
      </Scroll>
    </>
  );
}
