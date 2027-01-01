// src/components/CarpoolMatchSearch.tsx
// UC #11 steps 2–6: the student enters travel location, destination, date and time,
// sees compatible students, picks one and sends a ride request.
import React, { useState } from 'react';
import { carpoolApi, type CarpoolPost, type CarpoolRequestStatus } from '../phase2/services/carpool.service';
import { CarpoolProfileCard } from './CarpoolProfileCard';
import { C, FONT, fieldInput, fieldLabel, formatRideTime, panel, primaryButton, sectionTitle, segmented, segmentedTrack } from './carpoolUi';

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
  /** Status of requests the student already sent, by post id. */
  myRequestStatusByPost?: Record<string, CarpoolRequestStatus>;
}

function todayLocalISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Larger text for this panel (the shared carpool styles stay the same elsewhere).
const titleStyle: React.CSSProperties = { ...sectionTitle, fontSize: '22px' };
const labelStyle: React.CSSProperties = { ...fieldLabel, fontSize: '15px', gap: '8px' };
const inputStyle: React.CSSProperties = { ...fieldInput, height: '48px', fontSize: '16px' };
const roleButton = (active: boolean): React.CSSProperties => ({ ...segmented(active), height: '40px', fontSize: '15px' });
const searchButton = (disabled: boolean): React.CSSProperties => ({ ...primaryButton(disabled), height: '48px', fontSize: '16px' });

const ROLE_OPTIONS: { value: SearchRole; label: string }[] = [
  { value: 'RIDER', label: 'I need a ride' },
  { value: 'DRIVER', label: "I'm driving" },
  { value: 'BOTH', label: 'Either' },
];

export const CarpoolMatchSearch: React.FC<CarpoolMatchSearchProps> = ({
  apiBaseUrl,
  currentUserId,
  initialOrigin = '',
  initialDestination = 'CSULB',
  initialRole = 'RIDER',
  onSelectMatch,
  onRequestMatch,
  requestingPostId = null,
  myRequestStatusByPost = {},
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
      !originArea.trim() && 'where you are leaving from',
      !destination.trim() && 'destination',
      !departureDate && 'date',
      !departureTime && 'time',
    ].filter(Boolean);
    if (missing.length > 0) {
      setErrorMessage(`Please add ${missing.join(', ')}.`);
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
      setErrorMessage(err instanceof Error ? err.message : 'Something went wrong while searching. Try again.');
      setMatches([]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section style={{ ...panel, fontFamily: FONT }} aria-labelledby="carpool-search-title">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap', marginBottom: '18px' }}>
        <div>
          <h3 id="carpool-search-title" style={titleStyle}>Find a match</h3>
          <p style={{ margin: '6px 0 0', fontSize: '16px', color: C.muted, lineHeight: 1.5 }}>
            We show students on a similar route within 45 minutes of your time.
          </p>
        </div>
        <div style={{ ...segmentedTrack, flex: '1 1 260px', maxWidth: '100%' }} role="radiogroup" aria-label="I am">
          {ROLE_OPTIONS.map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={role === o.value} onClick={() => setRole(o.value)} style={roleButton(role === o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleSearch}
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '16px', alignItems: 'end' }}
      >
        <label style={labelStyle}>
          Leaving from
          <input type="text" placeholder="City or ZIP, e.g. Torrance" value={originArea} onChange={(e) => setOriginArea(e.target.value)} style={inputStyle} />
        </label>
        <label style={labelStyle}>
          Going to
          <input type="text" placeholder="e.g. CSULB ECS" value={destination} onChange={(e) => setDestination(e.target.value)} style={inputStyle} />
        </label>
        <label style={labelStyle}>
          Date
          <input type="date" min={todayLocalISO()} value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} style={inputStyle} />
        </label>
        <label style={labelStyle}>
          Time
          <input type="time" value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} style={inputStyle} />
        </label>
        <button type="submit" disabled={isLoading} style={searchButton(isLoading)}>
          {isLoading ? 'Searching…' : 'Search'}
        </button>
      </form>

      {errorMessage && (
        <p role="alert" style={{ margin: '14px 0 0', fontSize: '16px', fontWeight: 600, color: C.red }}>
          {errorMessage}
        </p>
      )}

      {/* Ext. 3a */}
      {!isLoading && hasSearched && !errorMessage && matches.length === 0 && (
        <div role="status" style={{ marginTop: '16px', padding: '14px 16px', borderRadius: '10px', background: C.canvas, fontSize: '16px', color: C.text, lineHeight: 1.55 }}>
          <strong style={{ color: C.ink }}>No matches yet.</strong> Nobody is on that route within 45 minutes of {formatRideTime(departureTime)}. Try a
          different time, or post your ride so other students can find you.
        </div>
      )}

      {matches.length > 0 && (
        <div style={{ marginTop: '20px' }}>
          <p style={{ margin: '0 0 12px', fontSize: '16px', fontWeight: 700, color: C.text }}>
            {matches.length} match{matches.length === 1 ? '' : 'es'} found
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))', gap: '14px' }}>
            {matches.map((match) => (
              <CarpoolProfileCard
                key={match.id}
                post={match}
                onRequestMatch={onRequestMatch}
                isRequesting={requestingPostId === match.id}
                onViewDetails={onSelectMatch}
                myRequestStatus={myRequestStatusByPost[match.id] ?? null}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export default CarpoolMatchSearch;
