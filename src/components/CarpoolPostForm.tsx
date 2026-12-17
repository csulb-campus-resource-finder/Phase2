// src/components/CarpoolPostForm.tsx
// UC #11: publish a ride offer (driver) or a ride request (rider).
import React, { useState } from 'react';
import { carpoolApi, type CarpoolPost, type CarpoolRole } from '../phase2/services/carpool.service';
import { C, FONT, fieldInput, fieldLabel, panel, primaryButton, secondaryButton, sectionTitle, segmented, segmentedTrack } from './carpoolUi';

interface CarpoolPostFormProps {
  userId: string;
  defaultDisplayName?: string;
  apiBaseUrl?: string;
  onSuccess?: (post: CarpoolPost) => void;
  onCancel?: () => void;
}

function todayLocalISO(): string {
  // Local date (toISOString() is UTC, which is already "tomorrow" on a California evening).
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const CarpoolPostForm: React.FC<CarpoolPostFormProps> = ({ userId, defaultDisplayName = '', apiBaseUrl, onSuccess, onCancel }) => {
  const [displayName, setDisplayName] = useState<string>(defaultDisplayName);
  const [role, setRole] = useState<CarpoolRole>('DRIVER');
  const [originArea, setOriginArea] = useState<string>('');
  const [destination, setDestination] = useState<string>('CSULB');
  const [departureDate, setDepartureDate] = useState<string>(todayLocalISO);
  const [departureTime, setDepartureTime] = useState<string>('08:00');
  const [availableSeats, setAvailableSeats] = useState<number>(2);
  const [savedAlert, setSavedAlert] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!displayName.trim() || !originArea.trim() || !destination.trim()) {
      setErrorMessage('Please add your name, where you are leaving from, and your destination.');
      return;
    }

    try {
      setIsSubmitting(true);
      const created = await carpoolApi.createPost(
        {
          userId,
          displayName: displayName.trim(),
          role,
          originArea: originArea.trim(),
          destination: destination.trim(),
          departureDate,
          departureTime,
          availableSeats: role === 'DRIVER' ? Number(availableSeats) : 0,
          savedAlert,
        },
        apiBaseUrl
      );

      setStatusMessage(role === 'DRIVER' ? 'Your ride is posted. Riders can now request a seat.' : 'Your request is posted. Drivers can now offer you a ride.');
      onSuccess?.(created);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not publish your post. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ ...panel, fontFamily: FONT, display: 'flex', flexDirection: 'column', gap: '18px' }} aria-labelledby="carpool-post-title">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h3 id="carpool-post-title" style={sectionTitle}>Post a ride</h3>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: C.muted }}>Offer seats in your car, or let drivers know you need a ride.</p>
        </div>
        <div style={{ ...segmentedTrack, minWidth: '260px' }} role="radiogroup" aria-label="Post type">
          <button type="button" role="radio" aria-checked={role === 'DRIVER'} onClick={() => setRole('DRIVER')} style={segmented(role === 'DRIVER')}>
            I'm driving
          </button>
          <button type="button" role="radio" aria-checked={role === 'RIDER'} onClick={() => setRole('RIDER')} style={segmented(role === 'RIDER')}>
            I need a ride
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
        <label style={fieldLabel}>
          Your name
          <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="e.g. Nadhirah M." style={fieldInput} required />
        </label>
        <label style={fieldLabel}>
          Leaving from
          <input type="text" value={originArea} onChange={(e) => setOriginArea(e.target.value)} placeholder="City or ZIP, e.g. Torrance" style={fieldInput} required />
        </label>
        <label style={fieldLabel}>
          Going to
          <input type="text" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="e.g. CSULB Lot G4" style={fieldInput} required />
        </label>
        <label style={fieldLabel}>
          Date
          <input type="date" value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} style={fieldInput} required />
        </label>
        <label style={fieldLabel}>
          Departure time
          <input type="time" value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} style={fieldInput} required />
        </label>
        {role === 'DRIVER' && (
          <label style={fieldLabel}>
            Open seats
            <input type="number" min={1} max={8} value={availableSeats} onChange={(e) => setAvailableSeats(Number(e.target.value))} style={fieldInput} required />
          </label>
        )}
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', color: C.text, cursor: 'pointer' }}>
        <input type="checkbox" checked={savedAlert} onChange={(e) => setSavedAlert(e.target.checked)} style={{ width: '16px', height: '16px', accentColor: C.navy }} />
        Remind me before departure
      </label>

      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', borderTop: `1px solid ${C.line}`, paddingTop: '16px' }}>
        <button type="submit" disabled={isSubmitting} style={primaryButton(isSubmitting)}>
          {isSubmitting ? 'Publishing…' : role === 'DRIVER' ? 'Post my ride' : 'Post my request'}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} style={{ ...secondaryButton(), height: '40px' }}>
            Cancel
          </button>
        )}
        {statusMessage && (
          <span role="status" style={{ fontSize: '13px', fontWeight: 600, color: C.green }}>
            {statusMessage}
          </span>
        )}
        {errorMessage && (
          <span role="alert" style={{ fontSize: '13px', fontWeight: 600, color: C.red }}>
            {errorMessage}
          </span>
        )}
      </div>
    </form>
  );
};

export default CarpoolPostForm;
