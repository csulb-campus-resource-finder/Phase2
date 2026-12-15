// src/components/CarpoolMatchSearch.tsx
// UC #11 steps 2–6: the student enters travel location, destination, date and time,
// sees compatible students, picks one and sends a ride request.
import React, { useState } from 'react';
import { carpoolApi, type CarpoolPost } from '../phase2/services/carpool.service';
import { CarpoolProfileCard } from './CarpoolProfileCard';

type SearchRole = 'RIDER' | 'DRIVER' | 'BOTH';

interface CarpoolMatchSearchProps {
  apiBaseUrl?: string;
  /** The signed-in student's carpool id (their own posts are left out of the results). */
  currentUserId?: string;
  initialOrigin?: string;
  initialDestination?: string;
  initialRole?: SearchRole;
  onSelectMatch?: (match: CarpoolPost) => void;
  onRequestMatch?: (match: CarpoolPost) => void;
  requestingPostId?: string | null;
}

function todayLocalISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const fieldStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: '0.5rem',
  border: '1px solid #D1D5DB',
  boxSizing: 'border-box',
  marginTop: '4px',
};

const labelStyle: React.CSSProperties = { fontSize: '12px', fontWeight: 700, color: '#002B49' };

export const CarpoolMatchSearch: React.FC<CarpoolMatchSearchProps> = ({
  apiBaseUrl,
  currentUserId,
  initialOrigin = '',
  initialDestination = 'CSULB',
  initialRole = 'RIDER',
  onSelectMatch,
  onRequestMatch,
  requestingPostId = null,
}) => {
  const [role, setRole] = useState<SearchRole>(initialRole);
  const [originArea, setOriginArea] = useState<string>(initialOrigin);
  const [destination, setDestination] = useState<string>(initialDestination);
  const [departureDate, setDepartureDate] = useState<string>(todayLocalISO());
  const [departureTime, setDepartureTime] = useState<string>('08:00');
  const [matches, setMatches] = useState<CarpoolPost[]>([]);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    // Ext. 2a: ask for anything missing before searching.
    const missing = [
      !originArea.trim() && 'travel location',
      !destination.trim() && 'destination',
      !departureDate && 'date',
      !departureTime && 'time',
    ].filter(Boolean);
    if (missing.length > 0) {
      setErrorMessage(`Please complete: ${missing.join(', ')}.`);
      return;
    }

    try {
      setIsLoading(true);
      setHasSearched(true);
      const results = await carpoolApi.findMatches(
        { role, originArea, destination, departureDate, departureTime, userId: currentUserId },
        apiBaseUrl
      );
      setMatches(results);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unexpected error searching matches.');
      setMatches([]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section className="carpool-match-search" style={{ border: '1px solid #E5E7EB', borderRadius: '1rem', padding: '18px', background: '#FFFFFF' }}>
      <h3 style={{ margin: '0 0 12px', fontSize: '18px', fontWeight: 800, color: '#111827' }}>🔎 Find Carpool Matches</h3>

      <form
        onSubmit={handleSearch}
        className="carpool-match-form"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', alignItems: 'end' }}
      >
        <label style={labelStyle}>
          I am a
          <select value={role} onChange={(e) => setRole(e.target.value as SearchRole)} style={fieldStyle}>
            <option value="RIDER">Rider (looking for drivers)</option>
            <option value="DRIVER">Driver (looking for riders)</option>
            <option value="BOTH">Either</option>
          </select>
        </label>
        <label style={labelStyle}>
          Travel location
          <input type="text" placeholder="e.g., Torrance or 90501" value={originArea} onChange={(e) => setOriginArea(e.target.value)} style={fieldStyle} />
        </label>
        <label style={labelStyle}>
          Destination
          <input type="text" placeholder="e.g., CSULB ECS" value={destination} onChange={(e) => setDestination(e.target.value)} style={fieldStyle} />
        </label>
        <label style={labelStyle}>
          Date
          <input type="date" value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} style={fieldStyle} />
        </label>
        <label style={labelStyle}>
          Time
          <input type="time" value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} style={fieldStyle} />
        </label>
        <button
          type="submit"
          disabled={isLoading}
          style={{ padding: '9px 14px', borderRadius: '0.5rem', border: 'none', background: '#002B49', color: '#FFC72C', fontWeight: 800, cursor: 'pointer' }}
        >
          {isLoading ? 'Searching...' : 'Search Matches'}
        </button>
      </form>

      {errorMessage && (
        <p role="alert" style={{ color: '#DC2626', fontWeight: 700, fontSize: '13px', marginTop: '10px' }}>{errorMessage}</p>
      )}

      {/* Ext. 3a */}
      {!isLoading && hasSearched && !errorMessage && matches.length === 0 && (
        <p role="status" style={{ fontSize: '13px', color: '#6B7280', marginTop: '10px' }}>
          No compatible carpool matches for that route within 45 minutes of {departureTime}. Try a nearby time, or create a
          carpool post so other students can find you.
        </p>
      )}

      {matches.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px', marginTop: '14px' }}>
          {matches.map((match) => (
            <div key={match.id} style={{ border: '1px solid #E5E7EB', borderRadius: '0.8rem', padding: '10px', background: '#F9FAFB' }}>
              <CarpoolProfileCard
                post={match}
                onRequestMatch={onRequestMatch}
                isRequesting={requestingPostId === match.id}
              />
              {onSelectMatch && (
                <button
                  type="button"
                  onClick={() => onSelectMatch(match)}
                  style={{ marginTop: '6px', background: 'none', border: 'none', color: '#0369A1', fontWeight: 700, fontSize: '12px', cursor: 'pointer', textDecoration: 'underline' }}
                >
                  View details
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
