export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, n: number): string {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export const weekday = (key: string) => parseKey(key).getDay();
/** First day of the week that contains `key`. `start`: 0 = Sunday, 1 = Monday. */
export const weekStart = (key: string, start: number) => addDays(key, -((weekday(key) - start + 7) % 7));

/** Local time on a date, `minutes` after midnight. Can be negative (the evening before). DST-safe. */
export function at(key: string, minutes: number): Date {
  const d = parseKey(key);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes);
}

export const shortDate = (key: string) => { const d = parseKey(key); return `${MON[d.getMonth()]} ${d.getDate()}`; };

export function rangeLabel(days: string[]): string {
  if (!days.length) return 'No days picked';
  const a = days[0], b = days[days.length - 1];
  return a === b ? `${DOW[weekday(a)]} ${shortDate(a)}` : `${shortDate(a)} – ${shortDate(b)}`;
}

export function clock(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}
export const clockOf = (d: Date) => clock(d.getHours() * 60 + d.getMinutes());
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function parseTime(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(v);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Things to do ahead happen in the evening: 0 = later than that, on the day itself. 36 hours = thaw one night, marinate the next. */
export const nightsBefore = (hours: number) => (hours < 12 ? 0 : Math.max(1, Math.round(hours / 24)));

export function duration(minutes: number | null): string {
  if (minutes === null) return '1 bobillion yrs';
  if (minutes < 60) return `${minutes} min`;
  const m = minutes % 60;
  return `${Math.floor(minutes / 60)} hr${m ? ` ${m} min` : ''}`;
}
