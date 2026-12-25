import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import type { Reminder } from './engine/reminders.ts';

/** android/.../BarsPlugin.java */
const Bars = registerPlugin<{ set(o: { dark: boolean; color: string }): Promise<void> }>('Bars');

export const isApp = Capacitor.isNativePlatform();

const CHANNEL = 'cooking';
export type ReminderAction = 'open' | 'snooze' | 'nip';
export interface ReminderExtra { kind: Reminder['kind']; recipeId?: string; date?: string; meal?: string; title: string; body: string }

/** Android 13+ asks; browsers ask too, but only on HTTPS or localhost. */
export async function askNotifications(): Promise<boolean> {
  if (isApp) return (await LocalNotifications.requestPermissions()).display === 'granted';
  if (!('Notification' in window) || !window.isSecureContext) return false;
  return (Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission) === 'granted';
}

export async function canNotify(): Promise<boolean> {
  if (isApp) return (await LocalNotifications.checkPermissions()).display === 'granted';
  return 'Notification' in window && window.isSecureContext && Notification.permission === 'granted';
}

const extraOf = (r: Reminder): ReminderExtra => ({ kind: r.kind, recipeId: r.recipeId, date: r.date, meal: r.meal, title: r.title, body: r.body });

let webTimer = 0;
let webOpen: (e: ReminderExtra) => void = () => {};
let queue: Promise<unknown> = Promise.resolve();

/** Replaces everything that was scheduled before. */
export function scheduleReminders(reminders: Reminder[]): Promise<unknown> {
  return (queue = queue.catch(() => {}).then(() => (isApp ? scheduleApp(reminders) : scheduleWeb(reminders))).catch((e) => console.error('Scheduling reminders failed', e)));
}

async function scheduleApp(reminders: Reminder[]) {
  const { notifications: old } = await LocalNotifications.getPending();
  if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) });
  // Android refuses more than 500 alarms per app.
  const next = reminders.filter((r) => r.at.getTime() > Date.now()).slice(0, 200);
  if (!next.length) return;
  await LocalNotifications.schedule({
    notifications: next.map((r) => ({
      id: r.id, title: r.title, body: r.body, channelId: CHANNEL, smallIcon: 'ic_stat_buythis', iconColor: '#C2410C',
      actionTypeId: r.kind === 'cook' ? 'COOK' : undefined, extra: extraOf(r), schedule: { at: r.at, allowWhileIdle: true },
    })),
  });
}

/** Browsers can only ping while the page is open. */
async function scheduleWeb(reminders: Reminder[]) {
  clearInterval(webTimer);
  const left = [...reminders];
  webTimer = window.setInterval(() => {
    while (left.length && left[0].at.getTime() <= Date.now()) {
      const r = left.shift()!;
      if (Notification.permission !== 'granted' || Date.now() - r.at.getTime() > 3600_000) continue;
      const n = new Notification(r.title, { body: r.body, icon: 'icon-192.png', tag: String(r.id) });
      n.onclick = () => { window.focus(); webOpen(extraOf(r)); n.close(); };
    }
  }, 10_000);
}

export async function initPlatform(on: { reminder: (a: ReminderAction, e: ReminderExtra) => void; back: () => boolean; pause: () => void }) {
  webOpen = (e) => on.reminder('open', e);
  addEventListener('pagehide', on.pause);
  if (!isApp) return;
  await App.addListener('backButton', () => { if (!on.back()) void App.minimizeApp(); });
  await App.addListener('pause', on.pause);
  await LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    on.reminder(a.actionId === 'snooze' || a.actionId === 'nip' ? a.actionId : 'open', a.notification.extra as ReminderExtra);
  });
  await LocalNotifications.createChannel({ id: CHANNEL, name: 'Cooking reminders', description: 'When to start cooking, thaw and shop', importance: 4, vibration: true });
  await LocalNotifications.registerActionTypes({
    types: [{ id: 'COOK', actions: [{ id: 'open', title: 'Open recipe' }, { id: 'snooze', title: 'Snooze 10 min' }, { id: 'nip', title: 'Make it NIP' }] }],
  });
}

export async function setBars(dark: boolean, color: string) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  if (!isApp) return;
  await Bars.set({ dark, color });
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Plain http over the home network has no clipboard API.
    const t = document.createElement('textarea');
    t.value = text;
    t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}

/** Returns what to tell the user, or null if they backed out. */
export async function saveFile(name: string, text: string, type: string): Promise<string | null> {
  if (!isApp) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return `Saved ${name}`;
  }
  try {
    await Filesystem.writeFile({ path: name, data: text, directory: Directory.Documents, encoding: Encoding.UTF8 });
    return `Saved ${name} to Documents`;
  } catch {
    // Old Android without storage permission, or a file left by an earlier install: hand it to the share sheet.
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try { await Share.share({ files: [uri] }); return 'Shared'; } catch { return null; }
  }
}

export const canShare = isApp || 'share' in navigator;
export async function shareText(text: string, title?: string) {
  try {
    if (isApp) await Share.share({ title, text });
    else await navigator.share({ title, text });
  } catch { /* closed the sheet */ }
}
