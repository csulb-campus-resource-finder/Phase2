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
  /** When set, the form edits this ride instead of posting a new one. */
  editingPost?: CarpoolPost | null;
}

/** "08:00 AM" → "08:00" for the time box (older posts store 12-hour times). */
function toTimeInput(value: string): string {
  const m = String(value ?? '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return '08:00';
  let h = Number(m[1]);
  if (m[3]) h = (h % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

// Larger text for this form (the shared carpool styles stay the same elsewhere).
const titleStyle: React.CSSProperties = { ...sectionTitle, fontSize: '22px' };
const labelStyle: React.CSSProperties = { ...fieldLabel, fontSize: '15px', gap: '8px' };
const inputStyle: React.CSSProperties = { ...fieldInput, height: '48px', fontSize: '16px' };
const roleButton = (active: boolean): React.CSSProperties => ({ ...segmented(active), height: '40px', fontSize: '15px' });
const submitButton = (disabled: boolean): React.CSSProperties => ({ ...primaryButton(disabled), height: '48px', fontSize: '16px' });

function todayLocalISO(): string {
  // Local date (toISOString() is UTC, which is already "tomorrow" on a California evening).
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const CarpoolPostForm: React.FC<CarpoolPostFormProps> = ({ userId, defaultDisplayName = '', apiBaseUrl, onSuccess, onCancel, editingPost = null }) => {
  const editing = Boolean(editingPost);
  const [displayName, setDisplayName] = useState<string>(
    editingPost ? editingPost.displayName.replace(/\(\s*verified[^)]*\)/gi, '').trim() : defaultDisplayName
  );
  const [role, setRole] = useState<CarpoolRole>(editingPost?.role ?? 'DRIVER');
  const [originArea, setOriginArea] = useState<string>(editingPost?.originArea ?? '');
  const [destination, setDestination] = useState<string>(editingPost?.destination ?? 'CSULB');
  const [departureDate, setDepartureDate] = useState<string>(editingPost?.departureDate ?? todayLocalISO());
  const [departureTime, setDepartureTime] = useState<string>(editingPost ? toTimeInput(editingPost.departureTime) : '08:00');
  const [availableSeats, setAvailableSeats] = useState<number>(editingPost ? editingPost.availableSeats : 2);
  const [savedAlert, setSavedAlert] = useState<boolean>(editingPost?.savedAlert ?? false);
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
      if (editingPost) {
        const updated = await carpoolApi.updatePost(
          editingPost.id,
          {
            displayName: displayName.trim(),
            originArea: originArea.trim(),
            destination: destination.trim(),
            departureDate,
            departureTime,
            availableSeats: role === 'DRIVER' ? Number(availableSeats) : 0,
            savedAlert,
          },
          apiBaseUrl
        );
        setStatusMessage('Your ride was updated. Confirmed riders get a notification if the time or place changed.');
        onSuccess?.(updated);
        return;
      }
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
          <h3 id="carpool-post-title" style={titleStyle}>{editing ? 'Edit your ride' : 'Post a ride'}</h3>
          <p style={{ margin: '6px 0 0', fontSize: '16px', color: C.muted, lineHeight: 1.5 }}>Offer seats in your car, or let drivers know you need a ride.</p>
        </div>
        <div style={{ ...segmentedTrack, flex: '1 1 240px', maxWidth: '100%' }} role="radiogroup" aria-label="Post type">
          <button type="button" role="radio" aria-checked={role === 'DRIVER'} disabled={editing && role !== 'DRIVER'} onClick={() => setRole('DRIVER')} style={roleButton(role === 'DRIVER')}>
            I'm driving
          </button>
          <button type="button" role="radio" aria-checked={role === 'RIDER'} disabled={editing && role !== 'RIDER'} onClick={() => setRole('RIDER')} style={roleButton(role === 'RIDER')}>
            I need a ride
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '16px' }}>
        <label style={labelStyle}>
          Your name
          <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="e.g. Nadhirah M." style={inputStyle} required />
        </label>
        <label style={labelStyle}>
          Leaving from
          <input type="text" value={originArea} onChange={(e) => setOriginArea(e.target.value)} placeholder="City or ZIP, e.g. Torrance" style={inputStyle} required />
        </label>
        <label style={labelStyle}>
          Going to
          <input type="text" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="e.g. CSULB Lot G4" style={inputStyle} required />
        </label>
        <label style={labelStyle}>
          Date
          <input type="date" min={todayLocalISO()} value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} style={inputStyle} required />
        </label>
        <label style={labelStyle}>
          Departure time
          <input type="time" value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} style={inputStyle} required />
        </label>
        {role === 'DRIVER' && (
          <label style={labelStyle}>
            Open seats
            <input type="number" min={editing ? 0 : 1} max={8} value={availableSeats} onChange={(e) => setAvailableSeats(Number(e.target.value))} style={inputStyle} required />
          </label>
        )}
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '16px', color: C.text, cursor: 'pointer' }}>
        <input type="checkbox" checked={savedAlert} onChange={(e) => setSavedAlert(e.target.checked)} style={{ width: '20px', height: '20px', accentColor: C.navy }} />
        Remind me 30 minutes before departure (needs notifications turned on)
      </label>

      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', borderTop: `1px solid ${C.line}`, paddingTop: '16px' }}>
        <button type="submit" disabled={isSubmitting} style={submitButton(isSubmitting)}>
          {isSubmitting ? (editing ? 'Saving…' : 'Publishing…') : editing ? 'Save changes' : role === 'DRIVER' ? 'Post my ride' : 'Post my request'}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} style={{ ...secondaryButton(), height: '48px', fontSize: '16px' }}>
            Cancel
          </button>
        )}
        {statusMessage && (
          <span role="status" style={{ fontSize: '16px', fontWeight: 600, color: C.green }}>
            {statusMessage}
          </span>
        )}
        {errorMessage && (
          <span role="alert" style={{ fontSize: '16px', fontWeight: 600, color: C.red }}>
            {errorMessage}
          </span>
        )}
      </div>
    </form>
  );
};

export default CarpoolPostForm;
