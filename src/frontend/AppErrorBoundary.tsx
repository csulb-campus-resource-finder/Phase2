// src/frontend/AppErrorBoundary.tsx
// If any part of the app throws while rendering (for example a tab that gets
// unexpected data while offline), show a message with a way back instead of a blank page.
import React from 'react';

interface State {
  error: Error | null;
}

export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('App crashed:', error, info.componentStack);
  }

  private goToDashboard = () => {
    try {
      // The app reopens the last tab after a reload; start from the Dashboard instead.
      sessionStorage.removeItem('activeTab');
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: '#F8FAFC',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div style={{ maxWidth: '480px', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '28px' }}>
          <h1 style={{ margin: '0 0 8px', fontSize: '20px', color: '#002B49' }}>Something went wrong on this page</h1>
          <p style={{ margin: '0 0 16px', fontSize: '14px', color: '#475569', lineHeight: 1.5 }}>
            {offline
              ? "You're offline, and this page needed data that wasn't saved yet. The Dashboard, campus map and emergency contacts still work offline."
              : 'Try opening the Dashboard again. If this keeps happening, reload the page.'}
          </p>
          <button
            type="button"
            onClick={this.goToDashboard}
            style={{ padding: '10px 16px', borderRadius: '10px', border: 'none', background: '#002B49', color: '#FFC72C', fontWeight: 700, cursor: 'pointer' }}
          >
            Go to Dashboard
          </button>
          <details style={{ marginTop: '16px', fontSize: '12px', color: '#64748B' }}>
            <summary style={{ cursor: 'pointer' }}>Technical details</summary>
            <pre style={{ whiteSpace: 'pre-wrap', margin: '8px 0 0' }}>{String(error?.message || error)}</pre>
          </details>
        </div>
      </div>
    );
  }
}

export default AppErrorBoundary;