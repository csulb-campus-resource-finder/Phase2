import React, { useState } from 'react';

type CarpoolRole = 'RIDER' | 'DRIVER' | 'BOTH';

export interface CarpoolMatchProfile {
  id: string;
  userId: string;
  role: CarpoolRole;
  originZip: string;
  destinationZone: string;
  preferredDays: string[];
  departureTime: string;
  availableSeats: number;
  isActive: boolean;
  createdAt?: string;
}

interface CarpoolMatchSearchProps {
  apiBaseUrl?: string;
  initialOriginZip?: string;
  initialDestinationZone?: string;
  initialRole?: CarpoolRole;
  onSelectMatch?: (match: CarpoolMatchProfile) => void;
}

export const CarpoolMatchSearch: React.FC<CarpoolMatchSearchProps> = ({
  apiBaseUrl = 'http://localhost:3001',
  initialOriginZip = '',
  initialDestinationZone = 'CSULB Main / Lot E1',
  initialRole = 'RIDER',
  onSelectMatch,
}) => {
  const [role, setRole] = useState<CarpoolRole>(initialRole);
  const [originZip, setOriginZip] = useState<string>(initialOriginZip);
  const [destinationZone, setDestinationZone] = useState<string>(initialDestinationZone);
  const [matches, setMatches] = useState<CarpoolMatchProfile[]>([]);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!/^\d{5}$/.test(originZip.trim())) {
      setErrorMessage('Enter a valid 5-digit origin ZIP code.');
      return;
    }
    if (!destinationZone.trim()) {
      setErrorMessage('Enter a destination zone.');
      return;
    }

    try {
      setIsLoading(true);
      setHasSearched(true);

      const params = new URLSearchParams({
        originZip: originZip.trim(),
        destinationZone: destinationZone.trim(),
        role,
      });

      const response = await fetch(`${apiBaseUrl}/api/carpool/matches?${params.toString()}`);
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Failed to load carpool matches.');
      }

      setMatches(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unexpected error searching matches.');
      setMatches([]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section className="carpool-match-search">
      <h2>Find Carpool Matches</h2>

      <form onSubmit={handleSearch} className="carpool-match-form">
        <label>
          Your Role
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as CarpoolRole)}
          >
            <option value="RIDER">Rider (looking for Drivers)</option>
            <option value="DRIVER">Driver (looking for Riders)</option>
            <option value="BOTH">Both</option>
          </select>
        </label>

        <label>
          Origin ZIP Code
          <input
            type="text"
            inputMode="numeric"
            maxLength={5}
            placeholder="e.g., 90501"
            value={originZip}
            onChange={(e) => setOriginZip(e.target.value)}
            required
          />
        </label>

        <label>
          Destination Zone
          <input
            type="text"
            placeholder="e.g., CSULB Main / Lot E1"
            value={destinationZone}
            onChange={(e) => setDestinationZone(e.target.value)}
            required
          />
        </label>

        <button type="submit" disabled={isLoading}>
          {isLoading ? 'Searching...' : 'Search Matches'}
        </button>
      </form>

      {errorMessage && <p role="alert">{errorMessage}</p>}

      {!isLoading && hasSearched && !errorMessage && matches.length === 0 && (
        <p>No active carpool matches found for that route and role yet.</p>
      )}

      {matches.length > 0 && (
        <ul className="carpool-match-list">
          {matches.map((match) => (
            <li key={match.id} className="carpool-match-card">
              <div>
                <strong>{match.role}</strong> — ZIP {match.originZip} → {match.destinationZone}
              </div>
              <div>
                Departure: <span>{match.departureTime}</span> | Days:{' '}
                <span>{match.preferredDays.join(', ') || 'Flexible'}</span>
              </div>
              <div>
                Available Seats: <span>{match.availableSeats}</span>
              </div>
              {onSelectMatch && (
                <button type="button" onClick={() => onSelectMatch(match)}>
                  Connect / View Details
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default CarpoolMatchSearch;