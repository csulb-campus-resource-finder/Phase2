import React from 'react';

// Import local CSULB Walter Pyramid background image asset
import pyramidBkg from '../csulbbkg.jpg';

interface AboutPageProps {
  onBack?: () => void;
  /** Opens one of the app's tabs (e.g. 'schedule', 'carpool'). Without it the cards are not clickable. */
  onNavigate?: (tab: string) => void;
}

interface Feature {
  title: string;
  phase: 'Phase 1' | 'Phase 2';
  description: string;
  detail: string;
  tab?: string;
}

// Only features that exist in the app today, in the order of the tabs.
const FEATURES: Feature[] = [
  {
    title: 'Accounts, Sign-In & Two-Factor Verification',
    phase: 'Phase 1',
    description:
      'Create an account with password and username checks, then sign in with a second step: a code sent to your CSULB email or an authenticator app (TOTP). The app opens at the login page each time and signs you out after 7 days.',
    detail: 'bcrypt password hashing · JWT sessions · speakeasy TOTP · Nodemailer',
    tab: 'profile',
  },
  {
    title: 'Class Schedule Import & Calendar',
    phase: 'Phase 1',
    description:
      'Add classes by uploading a screenshot of your schedule (OCR), importing an .ics calendar file, or searching the course catalog. See them in a list or weekly calendar with your own colors.',
    detail: 'Tesseract.js OCR · .ics parsing · saved to your account in PostgreSQL',
    tab: 'schedule',
  },
  {
    title: 'Campus Map, Directions & Next Class',
    phase: 'Phase 1',
    description:
      'Search buildings and campus resources, get walking or driving directions with an arrival time, use your location, and tap "Find my next class" to route to the building of the class that is on now or coming up next.',
    detail: 'Google Maps JavaScript API · building positions from OpenStreetMap',
    tab: 'map',
  },
  {
    title: 'Indoor Navigator',
    phase: 'Phase 1',
    description: 'Find rooms inside campus buildings on a floor plan, with step-by-step directions and a step-free (elevator) route option.',
    detail: 'Floor schematics · accessible routes',
    tab: 'indoor',
  },
  {
    title: 'Basic Needs Directory & Emergency Contacts',
    phase: 'Phase 1',
    description:
      'Beach Pantry, housing, financial and legal help, plus emergency numbers (UPD, Student Health, CAPS). Saved on your device, so it works without Wi-Fi or cell data.',
    detail: 'Works offline',
    tab: 'directory',
  },
  {
    title: 'Official Resources',
    phase: 'Phase 1',
    description: 'One directory of official CSULB offices and services, with their phone numbers and csulb.edu links.',
    detail: 'Links to csulb.edu',
    tab: 'resources',
  },
  {
    title: 'Works Offline (PWA)',
    phase: 'Phase 1',
    description:
      'Install the app and keep using it with no connection: the app, your schedule and the pages you visited load from the device. Features that need live data say so instead of breaking.',
    detail: 'Service worker · Cache Storage · offline banner',
  },
  {
    title: 'Campus Life Planner',
    phase: 'Phase 2',
    description:
      'See your day and week around your classes: free time between classes, campus events that fit in a break, how to get from one class to the next, and upcoming Long Beach Transit arrivals.',
    detail: 'Your schedule + campus events + transit',
    tab: 'campus-life',
  },
  {
    title: 'Parking Traffic Map',
    phase: 'Phase 2',
    description:
      'Check how full each parking lot is on a map, sorted by distance to your next class or any building, with a suggested overflow lot and walking route when your lot is nearly full.',
    detail: 'Simulated occupancy (no public CSULB sensor feed) · real lot positions',
    tab: 'campus-life',
  },
  {
    title: 'Beach Bites & Free Food Alerts',
    phase: 'Phase 2',
    description:
      'Find free food and food trucks by campus area. Students can post a Beach Bites alert, and anyone who turned on notifications for that area gets a push notification, even with the app closed.',
    detail: 'Web Push notifications · alerts expire automatically',
    tab: 'events',
  },
  {
    title: 'Study Spot Crowd Check',
    phase: 'Phase 2',
    description:
      'See how busy the University Library, Horn Center and USU are right now. Crowd levels come from students who check in; each report is verified by their location at that moment, and the location is never stored.',
    detail: 'Location-verified, anonymous reports from the last 45 minutes',
    tab: 'events',
  },
  {
    title: 'Live Events & Clubs',
    phase: 'Phase 2',
    description:
      'Browse upcoming CSULB events and student organizations from CSULB Engage, RSVP to campus events, and join clubs. You can also get a notification when a new campus event is posted.',
    detail: 'CSULB Engage events · RSVP confirmation emails',
    tab: 'events',
  },
  {
    title: 'Marketplace & Safe Meetup Zones',
    phase: 'Phase 2',
    description:
      'Buy and sell textbooks and supplies with other students, chat with sellers in real time, and meet at well-lit campus meetup spots.',
    detail: 'Real-time chat with Socket.IO',
    tab: 'marketplace',
  },
  {
    title: 'Study Groups',
    phase: 'Phase 2',
    description: 'Find or start study groups for your courses: in person, remote or hybrid.',
    detail: 'Saved in PostgreSQL',
    tab: 'study-groups',
  },
  {
    title: 'Campus Carpool',
    phase: 'Phase 2',
    description:
      'Offer seats or ask for a ride, find students on a similar route within 45 minutes of your time, send ride requests, and accept or decline requests on your own posts.',
    detail: 'Route and time matching · seat counts update on accept',
    tab: 'carpool',
  },
  {
    title: 'Beach Perks Rewards',
    phase: 'Phase 2',
    description:
      'Earn points for helping the community (posting rides and listings, RSVPs, campus actions) and redeem them for perks. Your balance is saved to your account on every device.',
    detail: 'Points and badges saved per account',
    tab: 'rewards',
  },
];

export function AboutPage({ onBack, onNavigate }: AboutPageProps) {
  const phase1Count = FEATURES.filter((f) => f.phase === 'Phase 1').length;
  const phase2Count = FEATURES.length - phase1Count;

  return (
    <div style={{
      width: '100%',
      maxWidth: '100%',
      minHeight: '100vh',
      backgroundColor: '#FAF9F5', // Warm off-white/cream background matching the Login screen
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      padding: '28px 24px 120px 24px',
      color: '#111827',
      boxSizing: 'border-box',
      textAlign: 'left'
    }}>
      {/* Top Navigation & Title Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
        <div>
          <span style={{ fontSize: '11px', fontWeight: '800', color: '#6B7280', letterSpacing: '1.2px', textTransform: 'uppercase' }}>
            ABOUT THIS APP
          </span>
          <h1 style={{ margin: '4px 0 0 0', fontSize: '32px', fontWeight: '900', color: '#002B49', letterSpacing: '-0.5px' }}>
            About Campus Resource Finder
          </h1>
        </div>
        {onBack && (
          <button
            onClick={onBack}
            style={{
              padding: '10px 18px',
              borderRadius: '0.85rem',
              backgroundColor: '#FFFFFF',
              border: '1.5px solid #D1D5DB',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: '800',
              color: '#002B49',
              boxShadow: '0 2px 4px rgba(0,0,0,0.04)'
            }}
          >
            ← Back
          </button>
        )}
      </div>

      {/* Hero Banner Card - Featuring the CSULB Walter Pyramid Image Asset with Overlay */}
      <div style={{
        position: 'relative',
        borderRadius: '1.75rem',
        padding: '32px 28px',
        color: '#FFFFFF',
        marginBottom: '28px',
        backgroundImage: `linear-gradient(to bottom, rgba(0, 43, 73, 0.45), rgba(0, 43, 73, 0.92)), url(${pyramidBkg})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        boxShadow: '0 12px 28px -5px rgba(0, 43, 73, 0.3)',
        overflow: 'hidden'
      }}>
        <div style={{
          width: '44px',
          height: '44px',
          borderRadius: '12px',
          backgroundColor: '#FFC72C',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '16px',
          fontSize: '22px',
          boxShadow: '0 4px 10px rgba(0,0,0,0.15)'
        }}>
          🧭
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
          <span style={{ width: '16px', height: '3px', backgroundColor: '#FFC72C', display: 'inline-block', borderRadius: '2px' }}></span>
          <span style={{
            color: '#FFC72C',
            fontSize: '11px',
            fontWeight: '900',
            textTransform: 'uppercase',
            letterSpacing: '1.5px'
          }}>
            CSULB CAMPUS RESOURCE FINDER
          </span>
        </div>

        <h2 style={{ margin: '0 0 10px 0', fontSize: '28px', fontWeight: '900', letterSpacing: '-0.3px', color: '#FFFFFF' }}>
          Your week, in one place.
        </h2>
        <p style={{ margin: '0 0 24px 0', fontSize: '15px', color: '#F3F4F6', lineHeight: '1.6', fontWeight: '500', maxWidth: '640px' }}>
          Bring in your classes, then plan your day around them: find your next class, parking, free food, quiet study
          spots, rides and campus help. It keeps working offline when you lose signal on campus.
        </p>

        <button
          type="button"
          onClick={() => onNavigate?.('schedule')}
          disabled={!onNavigate}
          style={{
            width: '100%',
            backgroundColor: '#FFC72C',
            color: '#002B49',
            padding: '16px 20px',
            border: 'none',
            borderRadius: '1rem',
            fontSize: '15px',
            fontWeight: '900',
            cursor: onNavigate ? 'pointer' : 'default',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 4px 12px rgba(255, 199, 44, 0.35)'
          }}
        >
          <span>Add your classes (screenshot, .ics file or course search)</span>
          <span style={{ fontSize: '18px', fontWeight: '900' }}>→</span>
        </button>
      </div>

      {/* Section Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
        <h3 style={{ margin: 0, fontSize: '22px', fontWeight: '900', color: '#002B49' }}>
          Features
        </h3>
        <span style={{ fontSize: '13px', fontWeight: '800', color: '#6B7280' }}>
          Fall 2026 • {phase1Count} Phase 1 + {phase2Count} Phase 2 features
        </span>
      </div>

      <p style={{ fontSize: '13px', color: '#6B7280', margin: '0 0 20px 0', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span>ℹ️</span> {onNavigate ? 'Click a feature to open it.' : 'Everything listed here is available in the app today.'}
      </p>

      {/* Feature Cards List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '32px' }}>
        {FEATURES.map((f) => {
          const clickable = Boolean(onNavigate && f.tab);
          return (
            <div
              key={f.title}
              role={clickable ? 'button' : undefined}
              tabIndex={clickable ? 0 : undefined}
              onClick={clickable ? () => onNavigate!(f.tab!) : undefined}
              onKeyDown={clickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate!(f.tab!); } } : undefined}
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '1.25rem',
                padding: '20px',
                border: '1px solid #E5E7EB',
                borderLeft: `6px solid ${f.phase === 'Phase 1' ? '#002B49' : '#FFC72C'}`,
                boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                cursor: clickable ? 'pointer' : 'default'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '10px' }}>
                <h4 style={{ margin: 0, fontSize: '17px', fontWeight: '900', color: '#002B49' }}>
                  {f.title}
                </h4>
                <span style={{ fontSize: '12px', color: '#6B7280', fontWeight: '800', backgroundColor: '#F3F4F6', padding: '4px 8px', borderRadius: '6px', whiteSpace: 'nowrap' }}>{f.phase}</span>
              </div>
              <p style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#4B5563', lineHeight: '1.5', fontWeight: '500' }}>
                {f.description}
              </p>
              <div style={{ fontSize: '12px', color: '#6B7280', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <span>📍 {f.detail}</span>
                {clickable && <span style={{ color: '#002B49', fontWeight: '800' }}>Open →</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* Info Callout Box */}
      <div style={{
        backgroundColor: '#FEF9C3',
        borderRadius: '1.25rem',
        padding: '18px 20px',
        border: '1.5px solid #FEF08A',
        marginBottom: '32px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
          <span style={{ fontSize: '18px' }}>🛡️</span>
          <strong style={{ fontSize: '15px', color: '#854D0E', fontWeight: '900' }}>Your data. Your control.</strong>
        </div>
        <p style={{ margin: 0, fontSize: '13px', color: '#A16207', lineHeight: '1.5', fontWeight: '600' }}>
          Passwords are stored only as bcrypt hashes, and sign-ins expire after 7 days. Your location is used only when you
          ask (directions, "Follow me", study spot check-ins) and is never saved. Account data is kept in PostgreSQL on
          NeonDB over an encrypted (SSL) connection. Signing out removes your saved data from this device's offline cache.
        </p>
      </div>

      {/* Project Team & Engineering Specs Section */}
      <div style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '1.25rem',
        padding: '24px',
        border: '1px solid #E5E7EB',
        boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
      }}>
        <h3 style={{ margin: '0 0 16px 0', fontSize: '20px', fontWeight: '900', color: '#002B49' }}>
          Engineering Team & Architecture
        </h3>

        <div style={{ marginBottom: '18px' }}>
          <strong style={{ fontSize: '14px', color: '#111827', display: 'block', marginBottom: '8px', fontWeight: '800' }}>
            CECS 491A Project Authors:
          </strong>
          <p style={{ margin: 0, fontSize: '14px', color: '#4B5563', lineHeight: '1.7', fontWeight: '500' }}>
            • Ashley Celis<br />
            • James Young<br />
            • Kyle Nguyen<br />
            • <strong style={{ color: '#002B49', fontWeight: '800' }}>Nadhirah Michael-Ho</strong><br />
            • Thien Phuc Tran<br />
            • Wardah Abuhadba
          </p>
        </div>

        <div style={{ borderTop: '1px solid #F3F4F6', paddingTop: '16px' }}>
          <strong style={{ fontSize: '14px', color: '#111827', display: 'block', marginBottom: '8px', fontWeight: '800' }}>
            Technical Stack:
          </strong>
          <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#4B5563', lineHeight: '1.7', fontWeight: '500' }}>
            <li><strong>Frontend:</strong> React, TypeScript, Vite; installable PWA with a service worker (offline cache) and Web Push</li>
            <li><strong>Backend:</strong> Node.js with Express and Socket.IO (TypeScript, run with tsx)</li>
            <li><strong>Database:</strong> PostgreSQL on NeonDB, accessed with node-postgres and Prisma</li>
            <li><strong>Integrations:</strong> Google Maps JavaScript API, CSULB Engage events, Tesseract.js OCR, Nodemailer email</li>
            <li><strong>Testing &amp; CI:</strong> Jest (ts-jest), GitHub Actions with Neon preview branches, Docker</li>
          </ul>
        </div>
      </div>
    </div>
  );
}