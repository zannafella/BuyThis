import { recipe } from './catalog.ts';
import { addDays, at, dateKey, duration, nightsBefore, weekday } from './dates.ts';
import type { PlannedMeal } from './plan.ts';
import { totalMinutes } from './plan.ts';
import type { Meal } from './types.ts';

export interface Reminder {
  /** Stable for the same meal and kind, so rescheduling replaces instead of duplicating. */
  id: number;
  at: Date;
  kind: 'cook' | 'advance' | 'shop' | 'nip';
  title: string;
  body: string;
  recipeId?: string;
  date?: string;
  meal?: Meal;
}

export interface ReminderSettings {
  times: Record<Meal, number>;
  /** Cooking reminders. */
  cook: boolean;
  /** Minutes on top of the recipe's total time. */
  buffer: number;
  /** Thaw, marinate, overnight prep. */
  advance: boolean;
  /** 3 PM "what's for dinner?" on days with no dinner planned. */
  nip: boolean;
  shop: { on: boolean; weekday: number; time: number };
}

const NIGHT_BEFORE = 20 * 60;
const NIP_TIME = 15 * 60;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % 2147483000 + 1; // Android wants a positive 32-bit int.
}

export function cookStart(p: PlannedMeal, s: ReminderSettings): Date | null {
  if (p.slot.kind !== 'recipe') return null;
  const mins = totalMinutes(recipe(p.slot.id));
  return mins === null ? null : at(p.date, s.times[p.meal] - mins - s.buffer);
}

/** Everything from `now` on, in time order. `nipDays` are the days that may get a NIP nudge. */
export function buildReminders(planned: PlannedMeal[], nipDays: string[], s: ReminderSettings, now: Date): Reminder[] {
  const out: Reminder[] = [];
  for (const p of planned) {
    if (p.slot.kind !== 'recipe') continue;
    const r = recipe(p.slot.id);
    const base = { recipeId: r.id, date: p.date, meal: p.meal };
    const start = cookStart(p, s);
    if (!start) {
      if (s.cook) out.push({ ...base, id: hash(`cook ${p.date} ${p.meal}`), at: at(p.date, 9 * 60), kind: 'cook', title: `Start ${r.name} now`, body: 'You were supposed to begin in the Precambrian.' });
      continue;
    }
    if (s.cook) {
      out.push({ ...base, id: hash(`cook ${p.date} ${p.meal}`), at: start, kind: 'cook', title: `Time to start ${r.name}`, body: `${duration(totalMinutes(r))}. Tap for the recipe.` });
    }
    if (s.advance) {
      r.advance.forEach((a, i) => {
        const nights = nightsBefore(a.hoursBefore);
        const when = nights ? at(addDays(p.date, -nights), NIGHT_BEFORE) : new Date(start.getTime() - a.hoursBefore * 3600_000);
        out.push({ ...base, id: hash(`adv${i} ${p.date} ${p.meal}`), at: when, kind: 'advance', title: a.text, body: `For ${r.name}.` });
      });
    }
  }
  if (s.nip) {
    for (const d of nipDays) out.push({ id: hash(`nip ${d}`), at: at(d, NIP_TIME), kind: 'nip', date: d, meal: 'dinner', title: 'What’s for dinner?', body: 'Nothing in particular is planned today. Tap to pick something.' });
  }
  if (s.shop.on) {
    let d = dateKey(now);
    while (weekday(d) !== s.shop.weekday) d = addDays(d, 1);
    for (let i = 0; i < 5; i++, d = addDays(d, 7)) {
      out.push({ id: hash(`shop ${d}`), at: at(d, s.shop.time), kind: 'shop', title: 'Shopping day', body: 'Your grocery list is ready.' });
    }
  }
  // Two dinners thawing the same chicken on the same evening is one reminder.
  const seen = new Set<string>();
  return out
    .filter((r) => r.at > now)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .filter((r) => {
      const key = `${r.at.getTime()} ${r.title}`;
      return !seen.has(key) && !!seen.add(key);
    });
}
