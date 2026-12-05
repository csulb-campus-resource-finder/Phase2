import React from 'react';
import type { CarpoolPost } from '../phase2/services/carpool.service';

interface CarpoolProfileCardProps {
  post: CarpoolPost;
  onRequestMatch?: (post: CarpoolPost) => void;
  isRequesting?: boolean;
}

export const CarpoolProfileCard: React.FC<CarpoolProfileCardProps> = ({
  post,
  onRequestMatch,
  isRequesting = false,
}) => {
  return (
    <article className="carpool-post-card">
      <header>
        <strong>{post.displayName}</strong> &mdash; <span>{post.role}</span>
        {post.savedAlert && <span>Alert Saved</span>}
      </header>

      <p>
        <strong>Route:</strong> {post.originArea} &rarr; {post.destination}
      </p>

      <dl>
        <div>
          <dt>Date</dt>
          <dd>{post.departureDate}</dd>
        </div>
        <div>
          <dt>Departure Time</dt>
          <dd>{post.departureTime}</dd>
        </div>
        <div>
          <dt>Available Seats</dt>
          <dd>{post.role === 'DRIVER' ? post.availableSeats : 'N/A (Rider)'}</dd>
        </div>
      </dl>

      {onRequestMatch && (
        <button
          type="button"
          disabled={isRequesting || (post.role === 'DRIVER' && post.availableSeats <= 0)}
          onClick={() => onRequestMatch(post)}
        >
          {isRequesting ? 'Sending Request...' : 'Request Match'}
        </button>
      )}
    </article>
  );
};

export default CarpoolProfileCard;