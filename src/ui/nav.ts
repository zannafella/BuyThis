import type { Filters } from '../engine/pick.ts';
import { NO_FILTERS } from '../engine/pick.ts';
import type { Meal } from '../engine/types.ts';
import { redraw } from '../store.ts';

export type Screen = 'intro' | 'recipes' | 'recipe' | 'week' | 'list' | 'settings';
export interface Route { screen: Screen; id?: string; date?: string; meal?: Meal }
const SCREENS: Screen[] = ['intro', 'recipes', 'recipe', 'week', 'list', 'settings'];

export function parseRoute(hash = location.hash): Route {
  const [screen, id, date, meal] = hash.replace(/^#\/?/, '').split('/');
  return SCREENS.includes(screen as Screen) ? { screen: screen as Screen, id, date, meal: meal as Meal | undefined } : { screen: 'recipes' };
}
export const go = (path: string) => { closeAll(); if (location.hash !== `#/${path}`) location.hash = `/${path}`; };
export const goRecipe = (id: string, at?: { date: string; meal: Meal }) => go(`recipe/${id}${at ? `/${at.date}/${at.meal}` : ''}`);

/** Back inside the app, or to the recipes when this was the first page. */
let depth = 0;
addEventListener('hashchange', () => { depth++; });
export function back() {
  if (depth > 0) { depth -= 2; history.back(); }
  else go('recipes');
}
export const canGoBack = () => depth > 0;

/** Screen state that isn't worth saving. */
export const ui = {
  filters: { ...NO_FILTERS } as Filters,
  filtersOpen: false,
  searchOpen: false,
  slot: null as { date: string; meal: Meal } | null,
  choosing: false,
  moving: null as { date: string; meal: Meal } | null,
  open: {} as Record<string, boolean>,
  skippedOpen: false,
  notify: false,
  scroll: {} as Record<string, number>,
};
export function setUi(patch: Partial<typeof ui>) { Object.assign(ui, patch); redraw(); }
/** Closes whatever is on top. False if nothing was. */
export function closeAll(): boolean {
  const any = !!(ui.slot || ui.moving);
  ui.slot = null; ui.moving = null; ui.choosing = false;
  if (any) redraw();
  return any;
}
