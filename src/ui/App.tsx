import { useEffect, useReducer } from 'preact/hooks';
import { setBars } from '../platform.ts';
import { dismissToast, getToast, isChecked, derived, usedIds, useStore } from '../store.ts';
import { Icon, Mark, Wordmark } from './bits.tsx';
import type { IconName } from './bits.tsx';
import { Intro } from './Intro.tsx';
import { List } from './List.tsx';
import { closeAll, go, parseRoute } from './nav.ts';
import { Browse, Detail } from './Recipes.tsx';
import { Settings } from './Settings.tsx';
import { Week } from './Week.tsx';

const dark = matchMedia('(prefers-color-scheme: dark)');
const TABS: [string, string, IconName][] = [['recipes', 'Recipes', 'recipes'], ['week', 'Week', 'week'], ['list', 'List', 'list'], ['settings', 'Settings', 'settings']];

export function App() {
  const s = useStore(), [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const f = () => { closeAll(); bump(0); };
    const leave = () => { if (getToast()) dismissToast(); f(); };
    addEventListener('hashchange', leave);
    dark.addEventListener('change', f);
    return () => { removeEventListener('hashchange', leave); dark.removeEventListener('change', f); };
  }, []);
  const isDark = s.theme === 'dark' || (s.theme === 'system' && dark.matches);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    void setBars(isDark, isDark ? '#15140F' : '#F7F5F0');
  }, [isDark]);

  const route = s.introDone ? parseRoute() : { screen: 'intro' as const };
  const toast = getToast(), { meals, list } = derived();
  const counts: Record<string, number> = {
    week: meals.reduce((n, m) => n + usedIds(m).length, 0),
    list: list.sections.flatMap((x) => x.items).filter((i) => !isChecked(i.id)).length,
  };
  const current = route.screen === 'recipe' ? (route.date ? 'week' : 'recipes') : route.screen;
  return (
    <div class={`app on-${route.screen}`}>
      {route.screen !== 'intro' && (
        <nav aria-label="Main">
          <span class="logo"><Wordmark /><Mark /></span>
          {TABS.map(([id, label, icon]) => (
            <button key={id} class={id === 'settings' ? 'only-wide' : ''} aria-current={current === id ? 'page' : undefined} onClick={() => go(id)}>
              <span class="ic"><Icon name={icon} size={22} width={2} />{counts[id] > 0 && <span class="count">{counts[id]}</span>}</span>{label}
            </button>
          ))}
        </nav>
      )}
      <main key={route.screen}>
        {route.screen === 'intro' && <Intro />}
        {route.screen === 'recipes' && <Browse />}
        {route.screen === 'recipe' && <Detail route={route} />}
        {route.screen === 'week' && <Week />}
        {route.screen === 'list' && <List />}
        {route.screen === 'settings' && <Settings />}
      </main>
      <div class="toast" role="status" hidden={!toast}>{toast && <><span>{toast.text}</span>{toast.undo && <button onClick={toast.undo}>Undo</button>}</>}</div>
    </div>
  );
}
