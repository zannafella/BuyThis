import { rangeLabel } from './dates.ts';
import type { GroceryList } from './grocery.ts';
import { money } from './grocery.ts';
import type { Reminder } from './reminders.ts';

export interface Extra {
  id: number;
  name: string;
  price: number;
  /** The shopping period it was bought in. Bought extras disappear once that week is over. */
  done: string | null;
}

/** What goes into a copied, shared or saved list. */
export interface ListOutput { title: boolean; gear: boolean; packs: boolean; have: boolean; total: boolean }
export const FULL_OUTPUT: ListOutput = { title: true, gear: true, packs: true, have: true, total: true };

export function listText(list: GroceryList, extras: Extra[], days: string[], isDone: (id: string) => boolean, period: string, total: string, md: boolean, out: ListOutput = FULL_OUTPUT): string {
  const head = (s: string) => (md ? `\n## ${s}\n` : `\n${s.toUpperCase()}\n`);
  const row = (done: boolean, s: string) => `${md ? '- ' : ''}[${done ? 'x' : ' '}] ${s}\n`;
  let t = out.title ? `${md ? '# ' : ''}BuyThis grocery list (${rangeLabel(days)})\n` : '';
  if (out.gear && list.missingGear.length) t += head('Gear you’re missing') + list.missingGear.map((g) => row(false, `${g.name} (for ${g.recipes.map((r) => r.name).join(', ')})`)).join('');
  for (const s of list.sections) {
    t += head(s.name) + s.items.map((i) => row(isDone(i.id), `${i.name}: ${i.amount}${out.packs && i.purchase.label ? ` (buy ${i.purchase.label})` : ''}`)).join('');
  }
  if (extras.length) t += head('Snacks & extras') + extras.map((e) => row(e.done === period, e.name + (e.price ? ` (${money(e.price)})` : ''))).join('');
  if (out.have && list.skipped.length) t += head('Check you have') + list.skipped.map((i) => `${md ? '- ' : ''}${i.name}: ${i.amount}\n`).join('');
  if (out.total) t += `\n${total}`;
  return `${t.trim()}\n`;
}

const pad = (n: number) => String(n).padStart(2, '0');
const icsTime = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');

/** RFC 5545 wants lines of at most 75 bytes. */
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = '', cur = '';
  for (const ch of line) {
    if (enc.encode(cur + ch).length > 73) { out += cur + '\r\n '; cur = ''; }
    cur += ch;
  }
  return out + cur;
}

/** A calendar file with an alarm per reminder, for phones that only use the website. */
export function remindersToIcs(reminders: Reminder[], now: Date): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const events = reminders.flatMap((r) => [
    'BEGIN:VEVENT', `UID:${r.id}-${icsTime(r.at)}@buythis`, `DTSTAMP:${stamp}`, `DTSTART:${icsTime(r.at)}`, 'DURATION:PT10M',
    `SUMMARY:${esc(r.title)}`, `DESCRIPTION:${esc(r.body)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${esc(r.title)}`, 'END:VALARM', 'END:VEVENT',
  ]);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BuyThis//EN', ...events, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
