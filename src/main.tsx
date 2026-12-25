import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/montserrat/wght.css';
import './styles.css';
import { render } from 'preact';
import type { Meal } from './engine/types.ts';
import { canNotify, initPlatform } from './platform.ts';
import { clearSlot, flash, flushReminders, getState, queueReminders, replaceState, snooze, tick } from './store.ts';
import { App } from './ui/App.tsx';
import { back, canGoBack, closeAll, go, goRecipe, parseRoute, setUi } from './ui/nav.ts';

render(<App />, document.getElementById('app')!);

void initPlatform({
  reminder(action, e) {
    if (action === 'snooze') { snooze(e); return flash('Snoozed for 10 minutes'); }
    if (action === 'nip' && e.date && e.meal) { clearSlot(e.date, e.meal as Meal); return go('week'); }
    if (e.kind === 'shop') return go('list');
    const day = e.date && getState().plan[e.date]?.[e.meal as Meal];
    if (e.recipeId) return goRecipe(e.recipeId, day && day.kind === 'recipe' && day.id === e.recipeId ? { date: e.date!, meal: e.meal as Meal } : undefined);
    go('week');
  },
  back() {
    if (closeAll()) return true;
    const { screen } = parseRoute();
    if (!getState().introDone || screen === 'recipes') return false;
    if (canGoBack()) back();
    else go('recipes');
    return true;
  },
  pause: flushReminders,
});
void canNotify().then((notify) => { setUi({ notify }); queueReminders(); });

setInterval(tick, 30_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); void canNotify().then((notify) => setUi({ notify })); } });

// For the automated checks only.
if (import.meta.env.DEV) Object.assign(window, { buythis: { getState, replaceState } });
