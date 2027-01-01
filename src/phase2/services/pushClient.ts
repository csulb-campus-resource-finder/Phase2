// src/phase2/services/pushClient.ts
// Browser side of Web Push: ask permission, subscribe through the service worker,
// and send the subscription (plus chosen categories and areas) to the server.

export type PushCategory = 'food' | 'events';

export interface PushPreferences {
  categories: PushCategory[];
  zones: string[]; // 'all' or CAMPUS_ZONES ids
}

const PREFS_KEY = 'crf_push_preferences_v1';

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function loadSavedPreferences(): PushPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (Array.isArray(p?.categories) && Array.isArray(p?.zones)) return p;
    }
  } catch {
    // ignore storage errors
  }
  return { categories: ['food', 'events'], zones: ['all'] };
}

function savePreferences(p: PushPreferences) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  return navigator.serviceWorker.register('/sw.js');
}

export async function getCurrentSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    return data?.error || fallback;
  } catch {
    return fallback;
  }
}

/** Turns notifications on (or updates the chosen categories/areas). Throws a readable Error. */
export async function enablePushNotifications(prefs: PushPreferences): Promise<void> {
  if (!isPushSupported()) {
    throw new Error('This browser does not support notifications. On iPhone, add the app to your Home Screen first.');
  }

  const keyRes = await fetch('/api/push/public-key');
  if (!keyRes.ok) throw new Error(await readError(keyRes, 'Notifications are not available right now.'));
  const { publicKey } = await keyRes.json();

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notifications are blocked. Allow them for this site in your browser settings, then try again.');
  }

  const reg = await getRegistration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
    if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      });
    } catch (err: any) {
      // The browser couldn't reach its push service (Brave with Google push off,
      // Incognito/Guest windows, or a network that blocks Google's push servers).
      if (err?.name === 'AbortError' || /push service/i.test(String(err?.message))) {
        throw new Error(
          "Your browser's push service isn't available. In Brave, turn on \"Use Google services for push messaging\" " +
            '(brave://settings/privacy). Otherwise use a normal Chrome or Edge window, not Incognito, or try another network.'
        );
      }
      throw err;
    }
  }
  // The sign-in token links this device to the student, so carpool alerts reach them too.
  let token: string | null = null;
  try {
    token = localStorage.getItem('sso_token');
  } catch {
    // storage blocked
  }
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ subscription: sub.toJSON(), ...prefs }),
  });
  if (!res.ok) throw new Error(await readError(res, 'Could not save your notification settings.'));
  savePreferences(prefs);
}

export async function disablePushNotifications(): Promise<void> {
  const sub = await getCurrentSubscription();
  if (!sub) return;
  await fetch('/api/push/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => {});
  await sub.unsubscribe();
}

/** Sends one test notification to this device, so students can check banners show up. */
export async function sendTestNotification(): Promise<void> {
  const sub = await getCurrentSubscription();
  if (!sub || Notification.permission !== 'granted') {
    throw new Error('Turn on notifications first.');
  }
  const res = await fetch('/api/push/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  });
  if (!res.ok) throw new Error(await readError(res, 'Could not send the test notification.'));
}

const LINKED_KEY = 'crf_push_linked_token_v1';

/**
 * If this device already has notifications on, tells the server who is signed in now.
 * Runs when the app opens and after sign-in, so personal alerts (carpool requests,
 * ride reminders) reach the right student without turning notifications off and on.
 * Does nothing if notifications are off or nothing changed. Never asks for permission.
 */
export async function relinkPushSubscription(): Promise<void> {
  if (!isPushSupported() || Notification.permission !== 'granted') return;

  let token: string | null = null;
  try {
    token = localStorage.getItem('sso_token');
  } catch {
    return;
  }
  if (!token) return;

  const sub = await getCurrentSubscription();
  if (!sub) return;

  const linkedAs = `${sub.endpoint}|${token}`;
  try {
    if (localStorage.getItem(LINKED_KEY) === linkedAs) return;
  } catch {
    // storage blocked: link anyway
  }

  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subscription: sub.toJSON(), ...loadSavedPreferences() }),
  });
  if (res.ok) {
    try {
      localStorage.setItem(LINKED_KEY, linkedAs);
    } catch {
      // ignore
    }
  }
}
