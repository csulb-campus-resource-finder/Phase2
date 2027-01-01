// src/components/NotificationCenter.tsx
// Two jobs, mounted once in index.tsx:
// 1. When a notification arrives while the app is open, also shows it as a banner
//    inside the page (the phone/computer still shows its own banner too).
// 2. Keeps this device linked to whoever is signed in, so personal alerts
//    (carpool requests, ride reminders) reach the right student.
import React, { useEffect, useState } from 'react';
import { relinkPushSubscription } from '../phase2/services/pushClient';

interface Banner {
  id: number;
  title: string;
  body: string;
  url: string;
}

export const NotificationCenter: React.FC = () => {
  const [banners, setBanners] = useState<Banner[]>([]);

  // 1. Messages from the service worker (public/sw.js) when a push arrives.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.type !== 'crf-push') return;
      const banner: Banner = {
        id: Date.now() + Math.random(),
        title: String(data.title || 'Campus Resource Finder'),
        body: String(data.body || ''),
        url: String(data.url || '/'),
      };
      setBanners((prev) => [...prev.slice(-2), banner]);
      window.setTimeout(() => setBanners((prev) => prev.filter((b) => b.id !== banner.id)), 8000);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  // 2. Link on open, then check every 15 seconds in case the student signed in or switched accounts.
  useEffect(() => {
    const run = () => void relinkPushSubscription().catch(() => {});
    run();
    const timer = window.setInterval(run, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const open = (b: Banner) => {
    setBanners((prev) => prev.filter((x) => x.id !== b.id));
    const target = new URL(b.url, window.location.origin);
    if (target.origin !== window.location.origin) {
      window.open(target.href, '_blank', 'noopener');
      return;
    }
    const tab = target.searchParams.get('tab');
    if (tab) {
      try {
        sessionStorage.setItem('activeTab', tab);
      } catch {
        // ignore
      }
    }
    window.location.assign('/');
  };

  if (banners.length === 0) return null;

  return (
    <div
      aria-live="polite"
      style={{
        position: 'fixed',
        top: 'max(12px, env(safe-area-inset-top))',
        right: '12px',
        left: '12px',
        zIndex: 10000,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: '8px',
        pointerEvents: 'none',
      }}
    >
      {banners.map((b) => (
        <div
          key={b.id}
          role="status"
          style={{
            pointerEvents: 'auto',
            width: 'min(380px, 100%)',
            background: '#002B49',
            color: '#FFFFFF',
            borderRadius: '14px',
            boxShadow: '0 12px 30px rgba(0,0,0,0.25)',
            padding: '12px 14px',
            display: 'flex',
            gap: '10px',
            alignItems: 'flex-start',
            fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
          }}
        >
          <button
            type="button"
            onClick={() => open(b)}
            style={{ all: 'unset', cursor: 'pointer', flex: 1, minWidth: 0, fontFamily: 'inherit' }}
          >
            <div style={{ fontWeight: 800, fontSize: '15px', marginBottom: '2px' }}>{b.title}</div>
            {b.body && <div style={{ fontSize: '13px', color: '#D1D5DB', lineHeight: 1.4 }}>{b.body}</div>}
          </button>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setBanners((prev) => prev.filter((x) => x.id !== b.id))}
            style={{ background: 'transparent', border: 'none', color: '#FFC72C', fontSize: '18px', fontWeight: 800, cursor: 'pointer', lineHeight: 1 }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
};

export default NotificationCenter;
