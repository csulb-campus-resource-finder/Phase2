import React, { useState } from 'react';
import {
  carpoolApi,
  type CarpoolPost,
  type CarpoolRole,
} from '../phase2/services/carpool.service';

interface CarpoolPostFormProps {
  userId: string;
  defaultDisplayName?: string;
  apiBaseUrl?: string;
  onSuccess?: (post: CarpoolPost) => void;
}

export const CarpoolPostForm: React.FC<CarpoolPostFormProps> = ({
  userId,
  defaultDisplayName = '',
  apiBaseUrl,
  onSuccess,
}) => {
  const [displayName, setDisplayName] = useState<string>(defaultDisplayName);
  const [role, setRole] = useState<CarpoolRole>('DRIVER');
  const [originArea, setOriginArea] = useState<string>('');
  const [destination, setDestination] = useState<string>('CSULB');
  // Local date (toISOString() is UTC, which is already "tomorrow" on a California evening).
  const [departureDate, setDepartureDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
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
      setErrorMessage('Please fill out your name, origin area, and destination.');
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

      setStatusMessage('Carpool post published.');
      onSuccess?.(created);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to publish carpool post.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="carpool-post-form">
      <h2>Create Carpool Post</h2>

      <label>
        Display Name
        <input
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="e.g., Nadhirah"
          required
        />
      </label>

      <label>
        Role
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as CarpoolRole)}
        >
          <option value="DRIVER">Driver</option>
          <option value="RIDER">Rider</option>
        </select>
      </label>

      <label>
        Origin Area
        <input
          type="text"
          value={originArea}
          onChange={(e) => setOriginArea(e.target.value)}
          placeholder="e.g., Torrance / 90501"
          required
        />
      </label>

      <label>
        Destination
        <input
          type="text"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          placeholder="e.g., CSULB Lot E1"
          required
        />
      </label>

      <label>
        Departure Date
        <input
          type="date"
          value={departureDate}
          onChange={(e) => setDepartureDate(e.target.value)}
          required
        />
      </label>

      <label>
        Departure Time
        <input
          type="time"
          value={departureTime}
          onChange={(e) => setDepartureTime(e.target.value)}
          required
        />
      </label>

      {role === 'DRIVER' && (
        <label>
          Available Seats
          <input
            type="number"
            min={1}
            max={8}
            value={availableSeats}
            onChange={(e) => setAvailableSeats(Number(e.target.value))}
            required
          />
        </label>
      )}

      <label>
        <input
          type="checkbox"
          checked={savedAlert}
          onChange={(e) => setSavedAlert(e.target.checked)}
        />
        Save departure alert for this trip
      </label>

      <button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Publishing...' : 'Publish Post'}
      </button>

      {statusMessage && <p role="status">{statusMessage}</p>}
      {errorMessage && <p role="alert">{errorMessage}</p>}
    </form>
  );
};

export default CarpoolPostForm;
