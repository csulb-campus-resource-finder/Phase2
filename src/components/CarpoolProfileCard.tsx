// src/components/CarpoolProfileCard.tsx
// One carpool post: who, route, when, seats, and the action for the viewer.
// Used in search results and in the "All rides" list.
import React from 'react';
import type { CarpoolMatchRequest, CarpoolPost, CarpoolRequestStatus } from '../phase2/services/carpool.service';
import {
  C,
  FONT,
  STATUS_STYLE,
  formatRideDate,
  formatRideTime,
  initials,
  isPastRide,
  pill,
  postedOn,
  primaryButton,
  secondaryButton,
  splitDisplayName,
} from './carpoolUi';

interface CarpoolProfileCardProps {
  post: CarpoolPost;
  /** Shown as the main button when the viewer can ask to join this ride. */
  onRequestMatch?: (post: CarpoolPost) => void;
  isRequesting?: boolean;
  /** The viewer's own post: shows requests with Accept / Decline. */
  isOwnPost?: boolean;
  requests?: CarpoolMatchRequest[];
  onRespond?: (requestId: string, status: Extract<CarpoolRequestStatus, 'ACCEPTED' | 'DECLINED'>) => void;
  respondingRequestId?: string | null;
  onViewDetails?: (post: CarpoolPost) => void;
  /** Request status the viewer already has on this post, if any. */
  myRequestStatus?: CarpoolRequestStatus | null;
  /** Own post: edit or delete the ride. */
  onEdit?: (post: CarpoolPost) => void;
  onDelete?: (post: CarpoolPost) => void;
  deleting?: boolean;
  /** Opens the chat for a request on the viewer's own post. */
  onMessage?: (request: CarpoolMatchRequest, post: CarpoolPost) => void;
}

const metaItem: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 };
const metaLabel: React.CSSProperties = { fontSize: '13px', fontWeight: 600, color: C.faint, textTransform: 'uppercase', letterSpacing: '0.04em' };
const metaValue: React.CSSProperties = { fontSize: '16px', fontWeight: 600, color: C.ink };

export const CarpoolProfileCard: React.FC<CarpoolProfileCardProps> = ({
  post,
  onRequestMatch,
  isRequesting = false,
  isOwnPost = false,
  requests = [],
  onRespond,
  respondingRequestId = null,
  onViewDetails,
  myRequestStatus = null,
  onEdit,
  onDelete,
  deleting = false,
  onMessage,
}) => {
  // The ✓ comes from the account (set by the server), not from the name.
  const { name, verified } = splitDisplayName(post.displayName, Boolean(post.verified));
  const isDriver = post.role === 'DRIVER';
  const past = isPastRide(post);
  const full = isDriver && post.availableSeats <= 0;
  const pending = requests.filter((r) => r.status === 'PENDING').length;

  const actionLabel = isDriver ? 'Request a seat' : 'Offer a ride';
  const canRequest = Boolean(onRequestMatch) && !isOwnPost && !past && !full && !myRequestStatus;

  return (
    <article
      style={{
        fontFamily: FONT,
        background: C.surface,
        border: `1px solid ${isOwnPost ? '#C7D2FE' : C.line}`,
        borderRadius: '14px',
        padding: '18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        height: '100%',
        boxSizing: 'border-box',
        opacity: past ? 0.7 : 1,
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
      }}
    >
      {/* Who */}
      <header style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div
          aria-hidden="true"
          style={{
            width: '46px',
            height: '46px',
            flexShrink: 0,
            borderRadius: '50%',
            background: isDriver ? C.navySoft : C.goldSoft,
            color: isDriver ? C.navy : C.amber,
            display: 'grid',
            placeItems: 'center',
            fontSize: '16px',
            fontWeight: 700,
          }}
        >
          {initials(name)}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <span style={{ fontSize: '17px', fontWeight: 700, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {name}
            </span>
            {verified && (
              <span title="Verified CSULB student" style={{ color: C.blue, fontSize: '15px', fontWeight: 700 }} aria-label="Verified CSULB student">
                ✓
              </span>
            )}
          </div>
          <div style={{ fontSize: '14px', color: C.muted, marginTop: '1px' }}>
            {verified ? 'Verified CSULB student' : 'CSULB student'}
            {post.createdAt ? ` · ${postedOn(post.createdAt)}` : ''}
          </div>
        </div>
        <span style={isDriver ? pill(C.navySoft, C.navy) : pill(C.goldSoft, C.amber)}>{isDriver ? 'Driver' : 'Rider'}</span>
      </header>

      {/* Route */}
      <div style={{ display: 'grid', gridTemplateColumns: '14px 1fr', columnGap: '10px', rowGap: '4px', alignItems: 'center' }}>
        <span style={{ width: '10px', height: '10px', borderRadius: '50%', border: `2px solid ${C.navy}`, boxSizing: 'border-box', justifySelf: 'center' }} />
        <span style={{ fontSize: '16px', color: C.text }}>{post.originArea}</span>
        <span style={{ width: '2px', height: '14px', background: C.line, justifySelf: 'center' }} />
        <span />
        <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: C.gold, justifySelf: 'center' }} />
        <span style={{ fontSize: '16px', color: C.ink, fontWeight: 600 }}>{post.destination}</span>
      </div>

      {/* When / seats */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: '10px',
          padding: '12px 14px',
          background: C.canvas,
          borderRadius: '10px',
        }}
      >
        <div style={metaItem}>
          <span style={metaLabel}>Date</span>
          <span style={metaValue}>{formatRideDate(post.departureDate)}</span>
        </div>
        <div style={metaItem}>
          <span style={metaLabel}>Departs</span>
          <span style={metaValue}>{formatRideTime(post.departureTime)}</span>
        </div>
        <div style={metaItem}>
          <span style={metaLabel}>{isDriver ? 'Seats' : 'Needs'}</span>
          <span style={{ ...metaValue, color: full ? C.red : C.ink }}>
            {isDriver ? (full ? 'Full' : `${post.availableSeats} open`) : '1 seat'}
          </span>
        </div>
      </div>

      {(post.savedAlert || isOwnPost || past) && (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {isOwnPost && <span style={pill('#EEF2FF', '#4338CA')}>Your post</span>}
          {post.savedAlert && <span style={pill(C.blueSoft, C.blue)}>🔔 Reminder 30 min before</span>}
          {past && <span style={pill('#F1F5F9', C.muted)}>Ride date has passed</span>}
        </div>
      )}

      {/* Requests on the viewer's own post */}
      {isOwnPost && (
        <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '15px', fontWeight: 700, color: C.ink }}>
            Ride requests{' '}
            <span style={{ color: C.muted, fontWeight: 500 }}>
              {requests.length === 0 ? '· none yet' : pending > 0 ? `· ${pending} waiting` : `· ${requests.length}`}
            </span>
          </div>
          {requests.map((req) => {
            const s = STATUS_STYLE[req.status];
            const busy = respondingRequestId === req.requestId;
            return (
              <div key={req.requestId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '16px', color: C.text, fontWeight: 500 }}>{req.requesterName}</span>
                {onMessage && (req.status === 'PENDING' || req.status === 'ACCEPTED') && (
                  <button type="button" onClick={() => onMessage(req, post)} style={{ ...secondaryButton(), height: '38px' }}>
                    💬 Message
                  </button>
                )}
                {req.status === 'PENDING' && onRespond ? (
                  <span style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRespond(req.requestId, 'ACCEPTED')}
                      style={{ ...secondaryButton(busy), height: '38px', background: C.green, borderColor: C.green, color: '#FFFFFF' }}
                    >
                      Accept
                    </button>
                    <button type="button" disabled={busy} onClick={() => onRespond(req.requestId, 'DECLINED')} style={{ ...secondaryButton(busy), height: '38px' }}>
                      Decline
                    </button>
                  </span>
                ) : (
                  <span style={pill(s.bg, s.fg)}>{s.label}</span>
                )}
              </div>
            );
          })}
          {(onEdit || onDelete) && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
              {onEdit && !past && (
                <button type="button" onClick={() => onEdit(post)} style={secondaryButton()}>
                  ✏️ Edit ride
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => onDelete(post)}
                  style={{ ...secondaryButton(deleting), color: C.red, borderColor: '#FECACA' }}
                >
                  {deleting ? 'Deleting…' : '🗑 Delete'}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Action for everyone else */}
      {!isOwnPost && (onRequestMatch || onViewDetails) && (
        <footer style={{ marginTop: 'auto', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {myRequestStatus ? (
            <span style={pill(STATUS_STYLE[myRequestStatus].bg, STATUS_STYLE[myRequestStatus].fg)}>
              Your request: {STATUS_STYLE[myRequestStatus].label}
            </span>
          ) : onRequestMatch ? (
            <button
              type="button"
              disabled={!canRequest || isRequesting}
              onClick={() => onRequestMatch(post)}
              style={{ ...primaryButton(!canRequest || isRequesting), flex: 1 }}
            >
              {isRequesting ? 'Sending…' : past ? 'No longer available' : full ? 'No seats left' : actionLabel}
            </button>
          ) : null}
          {onViewDetails && (
            <button type="button" onClick={() => onViewDetails(post)} style={secondaryButton()}>
              Details
            </button>
          )}
        </footer>
      )}
    </article>
  );
};

export default CarpoolProfileCard;
