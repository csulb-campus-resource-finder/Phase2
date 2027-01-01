// src/components/NotificationSettings.tsx
// Opt-in push notifications for new Beach Bites alerts and new campus events.
// Students choose which campus areas they want food alerts for, so no location is needed.
import React, { useEffect, useState } from 'react';
import { CAMPUS_ZONES } from '../phase2/services/campusAlertsService';
import {
  PushCategory,
  PushPreferences,
  disablePushNotifications,
  enablePushNotifications,
  getCurrentSubscription,
  isPushSupported,
  loadSavedPreferences,
  sendTestNotification,
} from '../phase2/services/pushClient';

const CATEGORY_LABELS: Record<PushCategory, string> = {
  food: '🍽️ Beach Bites & free food',
  events: '📅 New campus events',
};

const chip = (on: boolean): React.CSSProperties => ({
  padding: '6px 12px',
  borderRadius: '999px',
  border: `1px solid ${on ? '#002B49' : '#D1D5DB'}`,
  background: on ? '#002B49' : '#FFFFFF',
  color: on ? '#FFFFFF' : '#374151',
  fontSize: '12px',
  fontWeight: 700,
  cursor: 'pointer',
});

export const NotificationSettings: React.FC = () => {
  const supported = isPushSupported();
  const [prefs, setPrefs] = useState<PushPreferences>(loadSavedPreferences);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!supported) return;
    getCurrentSubscription()
      .then((sub) => setEnabled(Boolean(sub) && Notification.permission === 'granted'))
      .catch(() => setEnabled(false));
  }, [supported]);

  const toggleCategory = (c: PushCategory) =>
    setPrefs((p) => ({
      ...p,
      categories: p.categories.includes(c) ? p.categories.filter((x) => x !== c) : [...p.categories, c],
    }));

  const toggleZone = (z: string) =>
    setPrefs((p) => {
      if (z === 'all') return { ...p, zones: ['all'] };
      const current = p.zones.filter((x) => x !== 'all');
      const next = current.includes(z) ? current.filter((x) => x !== z) : [...current, z];
      return { ...p, zones: next.length ? next : ['all'] };
    });

  const save = async () => {
    if (prefs.categories.length === 0) {
      setMessage({ kind: 'error', text: 'Pick at least one notification type.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await enablePushNotifications(prefs);
      setEnabled(true);
      setMessage({ kind: 'ok', text: enabled ? 'Notification settings updated.' : "Notifications are on. You'll get alerts even when the app is closed." });
    } catch (err: any) {
      setMessage({ kind: 'error', text: err?.message || 'Could not turn on notifications.' });
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await sendTestNotification();
      setMessage({
        kind: 'ok',
        text:
          'Test sent. A banner should pop up in a few seconds. No banner? Check that notifications for your browser are ' +
          "allowed in your computer's or phone's settings, and that Do Not Disturb / Focus is off.",
      });
    } catch (err: any) {
      setMessage({ kind: 'error', text: err?.message || 'Could not send the test notification.' });
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await disablePushNotifications();
      setEnabled(false);
      setMessage({ kind: 'ok', text: 'Notifications are off.' });
    } catch {
      setMessage({ kind: 'error', text: 'Could not turn off notifications. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '1rem', padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>🔔 Campus Notifications</h3>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#4B5563' }}>
            Get an alert when free food is posted or a new campus event is added. Uses the areas you pick, not your location.
          </p>
        </div>
        <span
          style={{
            fontSize: '11px',
            fontWeight: 800,
            padding: '4px 10px',
            borderRadius: '999px',
            background: enabled ? '#DCFCE7' : '#F3F4F6',
            color: enabled ? '#166534' : '#4B5563',
          }}
        >
          {enabled ? 'ON' : 'OFF'}
        </span>
      </div>

      {!supported ? (
        <p style={{ marginTop: '12px', fontSize: '13px', color: '#92400E' }}>
          This browser doesn't support notifications. On iPhone, add the app to your Home Screen (Share → Add to Home Screen) and open it from there.
        </p>
      ) : (
        <>
          <p style={{ margin: '14px 0 6px', fontSize: '12px', fontWeight: 800, color: '#374151' }}>Notify me about</p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(Object.keys(CATEGORY_LABELS) as PushCategory[]).map((c) => (
              <button key={c} type="button" style={chip(prefs.categories.includes(c))} onClick={() => toggleCategory(c)} aria-pressed={prefs.categories.includes(c)}>
                {CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>

          <p style={{ margin: '14px 0 6px', fontSize: '12px', fontWeight: 800, color: '#374151' }}>Food alerts for these areas</p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" style={chip(prefs.zones.includes('all'))} onClick={() => toggleZone('all')} aria-pressed={prefs.zones.includes('all')}>
              All of campus
            </button>
            {CAMPUS_ZONES.map((z) => (
              <button key={z.id} type="button" style={chip(prefs.zones.includes(z.id))} onClick={() => toggleZone(z.id)} aria-pressed={prefs.zones.includes(z.id)}>
                {z.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '16px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={save}
              disabled={busy}
              style={{
                padding: '8px 16px',
                borderRadius: '0.5rem',
                border: 'none',
                background: '#FFC72C',
                color: '#002B49',
                fontWeight: 800,
                fontSize: '13px',
                cursor: busy ? 'wait' : 'pointer',
              }}
            >
              {busy ? 'Saving…' : enabled ? 'Save notification settings' : 'Turn on notifications'}
            </button>
            {enabled && (
              <button
                type="button"
                onClick={sendTest}
                disabled={busy}
                style={{ padding: '8px 16px', borderRadius: '0.5rem', border: '1px solid #002B49', background: '#FFFFFF', color: '#002B49', fontWeight: 800, fontSize: '13px', cursor: busy ? 'wait' : 'pointer' }}
              >
                🔔 Send a test notification
              </button>
            )}
            {enabled && (
              <button
                type="button"
                onClick={turnOff}
                disabled={busy}
                style={{ padding: '8px 16px', borderRadius: '0.5rem', border: '1px solid #D1D5DB', background: '#FFFFFF', color: '#374151', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
              >
                Turn off
              </button>
            )}
          </div>
        </>
      )}

      {message && (
        <p role="status" style={{ margin: '12px 0 0', fontSize: '12px', fontWeight: 700, color: message.kind === 'ok' ? '#166534' : '#B91C1C' }}>
          {message.text}
        </p>
      )}
    </section>
  );
};

export default NotificationSettings;
