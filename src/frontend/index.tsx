// Imports the React library.
import React from 'react';
// Imports ReactDOM from 'react-dom/client' for React 18 root rendering APIs.
import ReactDOM from 'react-dom/client';
// Imports the root App component from the local App file.
import App from './App';
// Shows a message instead of a blank page if the app crashes (for example offline).
import { AppErrorBoundary } from './AppErrorBoundary';
// Shows notifications inside the page while it is open, and links this device to the signed-in student.
import { NotificationCenter } from '../components/NotificationCenter';

// Tapping a notification opens links like /?tab=carpool: open that tab, then tidy the address bar.
try {
  const tab = new URLSearchParams(window.location.search).get('tab');
  if (tab && /^[a-z-]{2,30}$/.test(tab)) {
    sessionStorage.setItem('activeTab', tab);
    window.history.replaceState(null, '', window.location.pathname);
  }
} catch {
  // storage blocked: open the default tab
}

// Finds and retrieves the target DOM container element with the ID 'root' from the HTML document.
const rootElement = document.getElementById('root');

// Checks if the root DOM element exists before attempting to render.
if (rootElement) {
  // Creates a React root container attached to the DOM root element.
  const root = ReactDOM.createRoot(rootElement);
  // Renders the application inside the React StrictMode wrapper for development checks.
  root.render(
    <React.StrictMode>
      <AppErrorBoundary>
        <App />
        <NotificationCenter />
      </AppErrorBoundary>
    </React.StrictMode>
  );
}

// Registers the PWA Service Worker for offline caching support
// index.tsx (or main.tsx)

// Registered in both dev (npm run client, port 5173) and the built app (port 3001),
// so saved data still shows when there is no internet.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        console.log('SW registered: ', registration);
      })
      .catch((registrationError) => {
        console.log('SW registration failed: ', registrationError);
      });
  });
}