import markSvg from '../art/mark.svg?raw';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Recipe } from '../engine/types.ts';
import { ui } from './nav.ts';

const PATHS = {
  back: 'M15 18l-6-6 6-6',
  check: 'M5 12.5l4.5 4.5L19 7',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  filter: 'M3 5h18l-7 8v6l-4-2v-4z',
  search: 'M20 20l-4.5-4.5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z',
  recipes: 'M4.500 3v5a3.500 3.500 0 0 0 7 0V3M8 3v18M20 7a3 4 0 1 1-6 0 3 4 0 0 1 6 0zM17 11v10',
  week: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  settings: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M18 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM12 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM20 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  dice: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM9 9h.01M15 9h.01M9 15h.01M15 15h.01',
  share: 'M12 15V4M8 7.5L12 4l4 3.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5',
};
export type IconName = keyof typeof PATHS;
export function Icon({ name, size = 20, width = 2.2 }: { name: IconName; size?: number; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={name === 'grip' || name === 'dice' ? 2.6 : width} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

// Food drawings in the prototype's line style, on a 48×48 grid.
const GLYPHS: Record<string, string> = {
  plate: 'M38 24a14 14 0 1 1-28 0 14 14 0 0 1 28 0zM32 24a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM1.500 9v6a3 3 0 0 0 6 0V9M4.500 9v30M46 14a2.700 5 0 1 1-5.400 0 2.700 5 0 0 1 5.400 0zM43.300 19v20',
  bowl: 'M6 23h36c0 10-7 17-18 17S6 33 6 23zM16 40h16M14 23c0-5 4-8 8-6 2-5 9-5 10 0 3 0 4 3 3 6',
  pot: 'M9 20h30v14a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5zM5 24h4M39 24h4M8 20c0-4 7-6 16-6s16 2 16 6M24 14v-3M21 11h6',
  pan: 'M30 25a13 11 0 1 1-26 0 13 11 0 0 1 26 0zM30 24l14-7M23 25a6 5 0 1 1-12 0 6 5 0 0 1 12 0z',
  pasta: 'M7 26h34c0 8-7 14-17 14S7 34 7 26zM12 26c0-8 5-12 9-8 2 2 1 8-1 8M20 20c3-6 11-5 11 1 0 3-1 5-3 5M30 19c4-2 7 2 6 7M33 6l-6 13M37 7l-7 12',
  egg: 'M41 25c0 8-7 13-15 13-5 0-7-3-11-4-5-1-8-4-8-9 0-6 6-6 9-10s7-6 13-5c7 1 12 7 12 15zM31 24a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  pancake: 'M40 18c0 3-7 5-16 5S8 21 8 18s7-5 16-5 16 2 16 5zM8 18v5c0 3 7 5 16 5s16-2 16-5v-5M8 24v6c0 3 7 5 16 5s16-2 16-5v-6M20 14l4-4 5 3-4 4zM30 21v7a2 2 0 0 0 4 0v-3M3 39h42',
  sandwich: 'M8 19c-2-5 2-9 7-9h18c5 0 9 4 7 9zM6 24c3 3 6 3 9 0s6-3 9 0 6 3 9 0 6-3 9 0M8 29h32v5a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z',
  burger: 'M8 20c0-7 7-11 16-11s16 4 16 11zM17 14h.01M24 12.500h.01M31 15h.01M6 25h36M8 30l5 3 5-3 6 3 6-3 5 3 5-3M9 35h30c0 3-2 5-5 5H14c-3 0-5-2-5-5z',
  taco: 'M5 35c0-12 8-21 19-21s19 9 19 21zM11 20c0-4 4-6 6-3 1-4 6-5 8-2 3-3 7-1 8 2 3-1 5 2 4 5M17 28h.01M25 24h.01M31 30h.01',
  wrap: 'M15 21l16-9 4 7-15 22c-2 2-6 1-7-2zM17 20c-3-3 0-8 4-6 0-5 6-6 8-3 3-3 8-1 7 3 3 1 3 5 0 6M14 31l12-6',
  salad: 'M5 25h38c0 9-8 15-19 15S5 34 5 25zM11 25c-3-6 2-11 7-9 0-6 9-7 11-2 6-2 10 4 7 11M20 25c0-4 2-7 5-9M30 25c1-2 2-4 4-5',
  fish: 'M5 24c6-9 15-12 24-9 4 1 7 4 9 7l6-6v16l-6-6c-2 3-5 6-9 7-9 3-18 0-24-9zM14 22h.01M20 17c3 4 3 10 0 14',
  drumstick: 'M19 30c-5-5-3-14 4-19 6-4 14-3 17 1s2 12-3 17-13 6-18 1zM19 30l-7 6M12 36c1 3-1 6-4 5-1-2-2-2-3-3 0-3 3-5 7-2M27 14c-3 1-5 4-6 7',
  steak: 'M9 17c4-8 15-9 23-6 8 2 11 9 8 14-2 4-7 4-10 8-3 5-9 8-15 5S4 26 9 17zM20 21a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM26 17c4-1 8 1 9 4M22 32c3-1 4-4 7-6',
  pizza: 'M6 14c11-6 25-6 36 0L24 43zM9 19c9-4 21-4 30 0M21 25a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM31 27a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM25 34h.01',
  soup: 'M5 24h38c0 9-8 15-19 15S5 33 5 24zM16 39h16M17 18c-3-3 3-5 0-9M25 18c-3-3 3-5 0-9M33 18c-3-3 3-5 0-9',
  rice: 'M6 25h36c0 9-7 15-18 15S6 34 6 25zM10 25c0-8 6-13 14-13s14 5 14 13M19 19h.01M26 17h.01M31 21h.01M23 22h.01M38 5L27 13M43 8L32 15',
  skewer: 'M5 43L43 5M14 27l7 7M12 29c-3-3 5-10 8-7l6 6c3 3-4 10-7 8zM24 17c-3-3 5-10 8-7l6 6c3 3-4 10-7 8z',
  hotdog: 'M9 31C5 27 24 7 30 8c4 0 6 3 4 7M39 17c4 4-15 24-21 23-4 0-6-3-4-7M12 36c-4-4 20-28 24-24s-20 28-24 24zM17 31c0-4 4-2 4-5s4-2 4-5 4-2 4-5',
  cup: 'M12 16h24l-3 25H15zM10 16h28M25 16l5-12h5M14 26h20',
  bloop: 'M24 7c10 0 16 8 16 17 0 5 3 7 1 11s-6 0-9 3-5 4-8 1-6 2-9-1-6 0-8-4 1-6 1-10C8 15 14 7 24 7zM19 20h.01M30 18h.01',
  mug: 'M8 19h25v14a7 7 0 0 1-7 7H15a7 7 0 0 1-7-7zM33 22h3a5 5 0 0 1 0 11h-3M16 14c-3-3 3-5 0-9M25 14c-3-3 3-5 0-9',
  pepper: 'M30 14c8 1 10 9 5 16S19 43 7 41c9-3 11-7 13-14s4-14 10-13zM30 14c0-5 2-7 7-8M25 16c2 3 6 4 11 3',
};
export function Glyph({ r, size, width = 1.9 }: { r: Recipe; size: number; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width={width} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={GLYPHS[r.glyph] ?? GLYPHS.plate} />
    </svg>
  );
}
export const tile = (r: Recipe) => ({ '--h': String(r.hue) });

export function Switch({ on, label, toggle }: { on: boolean; label: string; toggle: () => void }) {
  return <button class="switch" role="switch" aria-checked={on} aria-label={label} onClick={toggle}><span /></button>;
}
export function Box({ on }: { on: boolean }) {
  return <span class={`box${on ? ' on' : ''}`}>{on && <Icon name="check" size={13} width={3.4} />}</span>;
}
export function Chip({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: ComponentChildren; label?: string }) {
  return <button class={`chip${on ? ' on' : ''}`} aria-pressed={on} aria-label={label} onClick={onClick}>{children}</button>;
}
export function Segments<T extends string | number>({ options, value, pick, label }: { options: [T, string][]; value: T; pick: (v: T) => void; label: string }) {
  return (
    <div class="segments" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} class={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => pick(v)}>{text}</button>)}
    </div>
  );
}
export function Stepper({ value, set, label = 'Serving for' }: { value: number; set: (n: number) => void; label?: string }) {
  return (
    <div class="stepper">
      <span>{label}</span>
      <div>
        <button aria-label="Fewer servings" disabled={value <= 1} onClick={() => set(value - 1)}>−</button>
        <b aria-live="polite">{value}</b>
        <button aria-label="More servings" disabled={value >= 12} onClick={() => set(value + 1)}>+</button>
      </div>
    </div>
  );
}
/** The logo: a place setting, and "Buy" light with "This" bold. The drawing is src/art/mark.svg, which the app icons use too. */
export const Mark = () => <span class="mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: markSvg }} />;
export const Wordmark = () => <span class="wordmark"><i>Buy</i>This</span>;

export function Header({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <div class="titlebar">
      <h1><span class="only-narrow brand"><Mark />{title === 'Recipes' ? <Wordmark /> : title}</span><span class="only-wide">{title}</span></h1>
      {children}
    </div>
  );
}

/** The scrolling part of a screen. Comes back to where you left it. */
export function Scroll({ id, class: cls = '', children }: { id: string; class?: string; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.scrollTop = ui.scroll[id] ?? 0;
    return () => { ui.scroll[id] = el.scrollTop; };
  }, [id]);
  return <div ref={ref} class={`scroll ${cls}`}>{children}</div>;
}
