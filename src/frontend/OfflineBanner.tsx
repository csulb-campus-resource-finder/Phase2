// src/frontend/OfflineBanner.tsx
// UC #4 steps 3–5 and UC #6 trigger: detect lost network, point students to the
// resources that still work offline (campus map list, pantry hours, emergency contacts).
import React, { useEffect, useState } from 'react';

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);
  return online;
}

/** Tabs that keep working without a connection (their data ships with the app). */
export const OFFLINE_READY_TABS = ['map', 'directory', 'resources', 'about'] as const;

const buttonStyle: React.CSSProperties = {
  padding: '8px 14px',
  borderRadius: '0.6rem',
  border: 'none',
  fontWeight: 800,
  fontSize: '13px',
  cursor: 'pointer',
};

export const OfflineBanner: React.FC<{
  onOpenEmergency: () => void;
  onOpenMap: () => void;
}> = ({ onOpenEmergency, onOpenMap }) => (
  <div
    role="alert"
    style={{
      background: '#7F1D1D',
      color: '#FFFFFF',
      padding: '12px 16px',
      borderRadius: '0.9rem',
      marginBottom: '16px',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: '12px',
      flexWrap: 'wrap',
    }}
  >
    <span style={{ fontSize: '14px', fontWeight: 700 }}>
      📴 You're offline. The campus map, Beach Pantry hours and emergency numbers still work.
    </span>
    <span style={{ display: 'flex', gap: '8px' }}>
      <button type="button" onClick={onOpenEmergency} style={{ ...buttonStyle, background: '#FFFFFF', color: '#991B1B' }}>
        🚨 Emergency Contacts
      </button>
      <button type="button" onClick={onOpenMap} style={{ ...buttonStyle, background: '#FFC72C', color: '#002B49' }}>
        🗺️ Campus Map
      </button>
    </span>
  </div>
);

/** UC #4 ext. 5a: shown on tabs that need the internet while offline. */
export const OfflineFeatureNotice: React.FC<{ onOpenEmergency: () => void }> = ({ onOpenEmergency }) => (
  <div
    role="status"
    style={{
      background: '#FEF2F2',
      border: '1px solid #FECACA',
      color: '#991B1B',
      padding: '14px 16px',
      borderRadius: '0.9rem',
      marginBottom: '16px',
      fontSize: '14px',
      fontWeight: 700,
    }}
  >
    This feature needs an internet connection. While you're offline, only the campus map, Beach Pantry hours and
    emergency numbers are available. Anything shown below may be out of date.{' '}
    <button
      type="button"
      onClick={onOpenEmergency}
      style={{ background: 'none', border: 'none', color: '#991B1B', textDecoration: 'underline', fontWeight: 800, cursor: 'pointer', padding: 0 }}
    >
      Open emergency contacts
    </button>
  </div>
);
