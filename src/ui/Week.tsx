import { useEffect, useRef, useState } from 'preact/hooks';
import { recipe } from '../engine/catalog.ts';
import { addDays, clockOf, dateKey, DOW, DOW_LONG, duration, parseKey, rangeLabel, shortDate, weekday } from '../engine/dates.ts';
import { remindersToIcs } from '../engine/exports.ts';
import { filterRecipes, NO_FILTERS } from '../engine/pick.ts';
import type { PlannedMeal } from '../engine/plan.ts';
import { totalMinutes } from '../engine/plan.ts';
import { cookStart } from '../engine/reminders.ts';
import type { Meal } from '../engine/types.ts';
import { MEAL_LABEL } from '../engine/types.ts';
import { askNotifications, isApp, saveFile } from '../platform.ts';
import { clearSlot, clearWeek, derived, dismissToast, fillEmpty, flash, getState, pickForSlot, placeFromTray, putSlot, repeatable, repeatWeek, setMode, setReminders, swap, toggleDay, upcomingReminders } from '../store.ts';
import { Glyph, Header, Icon, Scroll, Segments, Stepper, Switch, tile } from './bits.tsx';
import { go, goRecipe, setUi, ui } from './nav.ts';
import { Facts } from './Recipes.tsx';

function describe(p: PlannedMeal | undefined) {
  const s = getState();
  if (!p) return { title: 'NIP', sub: 'Nothing in particular. Your call.' };
  if (p.slot.kind === 'out') return { title: 'Eating out', sub: 'Nothing added to the list.' };
  if (p.slot.kind === 'leftovers') return p.from?.slot.kind === 'recipe'
    ? { title: 'Leftovers', sub: `${recipe(p.from.slot.id).name}, +${p.servings} servings on ${DOW[weekday(p.from.date)]}` }
    : { title: 'Leftovers', sub: 'No earlier meal to stretch. Put one before it.' };
  const r = recipe(p.slot.id), start = cookStart(p, s.reminders);
  const parts = [start ? duration(totalMinutes(r)) : '1 bobillion yrs · start immediately'];
  if (p.servings !== s.servings) parts.push(`for ${p.servings}`);
  if (start && s.reminders.cook) parts.push(`reminder ${clockOf(start)}`);
  return { title: r.name, sub: parts.join(' · ') };
}

export function Week() {
  const s = getState(), { days, meals, planned } = derived();
  const [drag, setDrag] = useState<{ meal: Meal; from: string; over: string } | null>(null);
  const at = new Map(planned.map((p) => [`${p.date} ${p.meal}`, p]));
  const today = dateKey(new Date());
  const tray = meals.flatMap((m) => s.tray[m].map((id) => ({ m, id })));
  const again = repeatable(), moving = ui.moving;
  const open = days.length * meals.length - planned.length;

  const tap = (date: string, meal: Meal) => {
    if (!moving) { dismissToast(); return setUi({ slot: { date, meal }, choosing: false }); }
    if (moving.meal !== meal) return flash(`Tap another ${MEAL_LABEL[moving.meal].toLowerCase()}`);
    swap(meal, moving.date, date);
    setUi({ moving: null });
  };

  return (
    <>
      <header>
        <Header title="Build your Meals" />
        <Segments label="Which days" value={s.mode} pick={setMode} options={[['rest', 'Rest of week'], ['next', 'Next week'], ['custom', 'Pick days']]} />
        {s.mode === 'custom' && (
          <div class="calendar">
            {Array.from({ length: 14 }, (_, i) => addDays(today, i)).map((d) => (
              <button key={d} class={s.custom.includes(d) ? 'on' : ''} aria-pressed={s.custom.includes(d)} aria-label={`${DOW_LONG[weekday(d)]} ${shortDate(d)}`} onClick={() => toggleDay(d)}>
                <span>{DOW[weekday(d)]}</span><b>{parseKey(d).getDate()}</b>
              </button>
            ))}
          </div>
        )}
        {moving
          ? <p class="hint"><span>Tap another {MEAL_LABEL[moving.meal].toLowerCase()} to swap with {DOW_LONG[weekday(moving.date)]}.</span><button class="plain" onClick={() => setUi({ moving: null })}>Cancel</button></p>
          : <p class="muted small">{rangeLabel(days)}. Tap a meal to change it, or drag the dots to swap days.</p>}
      </header>
      <Scroll id="week" class="week">
        {days.map((d) => (
          <article key={d} class={`card day${d === today ? ' today' : ''}`}>
            <h2>{DOW[weekday(d)]} <span class="muted">{d === today ? 'Today' : shortDate(d)}</span></h2>
            {meals.map((m) => {
              const p = at.get(`${d} ${m}`), text = describe(p);
              const lit = (moving?.meal === m && moving.date === d) || (drag?.meal === m && (drag.over === d || drag.from === d));
              const target = moving && moving.meal === m && moving.date !== d;
              return (
                <div key={m} class={`slot${lit ? ' lit' : ''}${target ? ' target' : ''}${drag?.meal === m && drag.from === d ? ' dragged' : ''}`} data-slot={`${d} ${m}`}>
                  <Grip meal={m} date={d} label={`${DOW_LONG[weekday(d)]} ${MEAL_LABEL[m].toLowerCase()}`} set={setDrag} />
                  <button class="main" aria-label={`${DOW_LONG[weekday(d)]} ${MEAL_LABEL[m]}: ${text.title}. ${text.sub}`} onClick={() => tap(d, m)}>
                    {meals.length > 1 && <span class="meal">{MEAL_LABEL[m]}</span>}
                    <span class="text"><strong class={p ? '' : 'muted'}>{text.title}</strong><span class="muted tiny">{text.sub}</span></span>
                  </button>
                  {p && <button class="x" aria-label={`Clear ${DOW_LONG[weekday(d)]} ${MEAL_LABEL[m].toLowerCase()}`} onClick={() => clearSlot(d, m)}><Icon name="close" size={18} /></button>}
                </div>
              );
            })}
          </article>
        ))}
        {!days.length && <div class="empty wide">Tap dates above to choose your days.</div>}
        {tray.length > 0 && (
          <div class="tray wide">
            <h3>Picked but not placed yet. Tap to place.</h3>
            <div class="chips">{tray.map(({ m, id }) => <button key={m + id} class="chip accent" onClick={() => placeFromTray(m, id)}>+ {meals.length > 1 && `${MEAL_LABEL[m]}: `}{recipe(id).name}</button>)}</div>
          </div>
        )}
        <div class="row wide tools">
          {again > 0 && <button class="outline" onClick={repeatWeek}>Repeat last week</button>}
          {open > 0 && <button class="outline dashed" onClick={fillEmpty}>Pick for empty slots</button>}
          <button class="outline" onClick={() => go('recipes')}>Add recipes</button>
          {planned.length > 0 && <button class="outline" onClick={clearWeek}>Clear week</button>}
        </div>
        <Reminders />
      </Scroll>
      <footer><button class="primary" onClick={() => go('list')}>Make my grocery list</button></footer>
      {ui.slot && <SlotSheet key={`${ui.slot.date} ${ui.slot.meal}`} date={ui.slot.date} meal={ui.slot.meal} />}
    </>
  );
}

/** Drag to swap with the same meal on another day. The keyboard gets the same through the sheet's "Move". */
function Grip({ meal, date, label, set }: { meal: Meal; date: string; label: string; set: (d: { meal: Meal; from: string; over: string } | null) => void }) {
  const over = useRef(''), scroll = useRef(0);
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement, box = el.closest('.scroll')!;
    el.setPointerCapture(e.pointerId);
    over.current = date;
    set({ meal, from: date, over: date });
    let x = e.clientX, y = e.clientY;
    const look = () => {
      const hit = document.elementFromPoint(x, y)?.closest('[data-slot]')?.getAttribute('data-slot')?.split(' ');
      const next = hit && hit[1] === meal ? hit[0] : date;
      if (next !== over.current) { over.current = next; set({ meal, from: date, over: next }); }
    };
    const move = (ev: PointerEvent) => { x = ev.clientX; y = ev.clientY; look(); };
    // Dragging near the top or bottom scrolls the week.
    scroll.current = window.setInterval(() => {
      const r = box.getBoundingClientRect(), by = y < r.top + 50 ? -9 : y > r.bottom - 50 ? 9 : 0;
      if (by) { box.scrollTop += by; look(); }
    }, 16);
    const end = (ev: PointerEvent) => {
      clearInterval(scroll.current);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      set(null);
      if (ev.type === 'pointerup') swap(meal, date, over.current);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };
  useEffect(() => () => clearInterval(scroll.current), []);
  return <span class="grip" title={`Drag ${label}`} onPointerDown={down}><Icon name="grip" size={18} /></span>;
}

function SlotSheet({ date, meal }: { date: string; meal: Meal }) {
  const s = getState(), slot = s.plan[date]?.[meal], ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const close = () => setUi({ slot: null, choosing: false });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); before?.focus?.(); };
  }, []);
  const r = slot?.kind === 'recipe' ? recipe(slot.id) : null;
  const put = (x: Parameters<typeof putSlot>[2]) => { putSlot(date, meal, x); close(); };
  const options = ui.choosing ? filterRecipes(meal, { ...NO_FILTERS, query }, s.servings) : [];
  options.sort((a, b) => Number(s.tray[meal].includes(b.id)) - Number(s.tray[meal].includes(a.id)));
  return (
    <div class="backdrop" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div class={`sheet${ui.choosing ? ' tall' : ''}`} role="dialog" aria-modal="true" aria-label={`${DOW_LONG[weekday(date)]} ${MEAL_LABEL[meal]}`} tabIndex={-1} ref={ref}>
        <div class="titlebar">
          <div><p class="muted small">{DOW_LONG[weekday(date)]} {MEAL_LABEL[meal].toLowerCase()}, {shortDate(date)}</p>
            <h2>{ui.choosing ? 'Choose a recipe' : r ? r.name : slot?.kind === 'out' ? 'Eating out' : slot?.kind === 'leftovers' ? 'Leftovers' : 'Nothing in particular'}</h2></div>
          <button class="square" aria-label="Close" onClick={close}><Icon name="close" /></button>
        </div>
        {ui.choosing ? (
          <>
            <input class="search" type="search" placeholder="Name, ingredient or style" aria-label="Search recipes" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
            <div class="scroll options">
              {options.map((o) => (
                <button key={o.id} onClick={() => put({ kind: 'recipe', id: o.id })}>
                  <span class="tile" style={tile(o)}><Glyph r={o} size={30} /></span>
                  <span class="text"><strong>{o.name}</strong><Facts r={o} servings={s.servings} /></span>
                </button>
              ))}
              {!options.length && <p class="empty">Nothing found.</p>}
            </div>
          </>
        ) : (
          <>
            {r && slot?.kind === 'recipe' && (
              <>
                <Stepper value={slot.servings ?? s.servings} set={(n) => putSlot(date, meal, { ...slot, servings: Math.min(12, Math.max(1, n)) })} />
                <div class="row">
                  <button class="primary" onClick={() => goRecipe(r.id, { date, meal })}>Open recipe</button>
                  <button class="outline" onClick={() => setUi({ slot: null, moving: { date, meal } })}>Move</button>
                </div>
              </>
            )}
            <h3>{slot ? 'Change to' : 'Make it'}</h3>
            <div class="choices">
              <button class="outline" onClick={() => setUi({ choosing: true })}><strong>{r ? 'Another recipe' : 'A recipe'}</strong><span>Choose from the list</span></button>
              <button class="outline" onClick={() => { pickForSlot(date, meal); close(); }}><strong>Pick for me</strong><span>Suits the rest of your week</span></button>
              <button class="outline" aria-pressed={slot?.kind === 'leftovers'} onClick={() => put({ kind: 'leftovers' })}><strong>Leftovers</strong><span>Cooks extra of the meal before</span></button>
              <button class="outline" aria-pressed={slot?.kind === 'out'} onClick={() => put({ kind: 'out' })}><strong>Eating out</strong><span>Nothing on the list</span></button>
              {slot && <button class="outline" onClick={() => put(undefined)}><strong>NIP</strong><span>Nothing in particular</span></button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Reminders() {
  const s = getState(), list = upcomingReminders();
  const [all, setAll] = useState(false);
  if (!derived().planned.length) return null;
  const on = s.reminders.cook, shown = all ? list : list.slice(0, 5);
  const allow = async () => { const ok = await askNotifications(); setUi({ notify: ok }); if (!ok) flash(isApp ? 'Notifications are off for BuyThis in Android’s settings' : 'This browser won’t allow notifications here'); };
  return (
    <section class="card reminders wide">
      <div class="line"><div><strong>Remind me</strong><p class="muted small">{on ? 'Counted back from your meal times' : 'Off. You’re on your own.'}</p></div>
        <Switch on={on} label="Remind me" toggle={() => setReminders({ cook: !on })} /></div>
      {list.length > 0 && <ul>{shown.map((r) => <li key={r.id}><b>{DOW[r.at.getDay()]} {clockOf(r.at)}</b><span class="muted">{r.title}</span></li>)}</ul>}
      {list.length > 5 && <button class="plain" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
      {list.length > 0 && !ui.notify && (
        <div class="note">
          {isApp ? <p>BuyThis isn’t allowed to send notifications yet.</p>
            : window.isSecureContext ? <p>Allow notifications to get pinged while this page is open. For pings any time, use the Android app or add these to your calendar.</p>
              : <p>Browsers don’t allow notifications from this address. Use the Android app, or add these to your calendar.</p>}
          {(isApp || window.isSecureContext) && <button class="chip" onClick={allow}>Allow notifications</button>}
        </div>
      )}
      {list.length > 0 && !isApp && <button class="outline" onClick={async () => { const m = await saveFile('BuyThis-reminders.ics', remindersToIcs(list, new Date()), 'text/calendar'); if (m) flash(m); }}>Add reminders to my calendar (.ics)</button>}
    </section>
  );
}
