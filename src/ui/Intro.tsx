import { useState } from 'preact/hooks';
import { MEALS, MEAL_LABEL } from '../engine/types.ts';
import { askNotifications, isApp } from '../platform.ts';
import { getState, set, toggleMeal } from '../store.ts';
import { Chip, Mark, Scroll, Wordmark } from './bits.tsx';
import { go, setUi } from './nav.ts';
import { KitchenChips, setTime, TimeInput } from './Settings.tsx';

const STEPS = [
  ['Pick recipes', 'Filter by price, time or calories, or let Pick for Me choose.'],
  ['Arrange your week', 'Swap meals around or leave some open. Open slots are NIP: Nothing In Particular.'],
  ['Shop one list', 'Shared ingredients combined, minus what’s in your pantry.'],
];

export function Intro() {
  const s = getState(), [page, setPage] = useState(0);
  const done = async () => {
    set({ introDone: true });
    go('recipes');
    if (isApp && s.reminders.cook) setUi({ notify: await askNotifications() });
  };
  return (
    <Scroll id={`intro${page}`} class="intro">
      {page === 0 ? (
        <>
          <div><h1 class="welcome"><Wordmark /><Mark /></h1><p class="muted">Pick your meals. Get one grocery list. Get pinged when it’s time to cook.</p></div>
          <ol>{STEPS.map(([t, d], i) => <li key={t} class="card"><span class="num">{i + 1}</span><div><strong>{t}</strong><p class="muted small">{d}</p></div></li>)}</ol>
          <div><h2>What do you want to plan?</h2><div class="chips even">{MEALS.map((m) => <Chip key={m} on={s.meals[m]} onClick={() => toggleMeal(m)}>{MEAL_LABEL[m]}</Chip>)}</div></div>
          <div><h2>When do you usually eat?</h2>
            {MEALS.filter((m) => s.meals[m]).map((m) => <label key={m} class="card line"><strong>{MEAL_LABEL[m]}</strong><TimeInput label={`${MEAL_LABEL[m]} time`} value={s.reminders.times[m]} set={(v) => setTime(m, v)} /></label>)}
            <p class="muted tiny">Type any time. Reminders count back from these.</p></div>
          <button class="primary big" onClick={() => setPage(1)}>Next</button>
        </>
      ) : (
        <>
          <div><h1>My Kitchen</h1><p class="muted">Tap what you own. If a recipe needs something else, your list will say so. The basics are already on.</p></div>
          <KitchenChips />
          <p class="muted small">You can change this any time in Settings.</p>
          <div class="row end"><button class="outline big" onClick={() => setPage(0)}>Back</button><button class="primary big" onClick={done}>Get started</button></div>
        </>
      )}
    </Scroll>
  );
}
