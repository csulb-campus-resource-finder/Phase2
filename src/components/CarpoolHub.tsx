// src/components/CarpoolHub.tsx
// UC #11 – Campus Carpool Hub page: search, post a ride, my requests, and all rides.
// State and API calls stay in App.tsx; this component only lays the page out.
import React, { useMemo, useState } from 'react';
import { carpoolApi, type CarpoolMatchRequest, type CarpoolPost, type CarpoolRequestStatus, type MyCarpoolRequest } from '../phase2/services/carpool.service';
import { CarpoolChat } from './CarpoolChat';
import { CarpoolMatchSearch } from './CarpoolMatchSearch';
import { CarpoolPostForm } from './CarpoolPostForm';
import { CarpoolProfileCard } from './CarpoolProfileCard';
import {
  C,
  FONT,
  STATUS_STYLE,
  formatRideDate,
  formatRideTime,
  isPastRide,
  panel,
  pill,
  primaryButton,
  rideStartsAt,
  secondaryButton,
  sectionTitle,
  segmented,
  segmentedTrack,
  splitDisplayName,
} from './carpoolUi';

type RespondStatus = Extract<CarpoolRequestStatus, 'ACCEPTED' | 'DECLINED' | 'CANCELLED'>;

export interface CarpoolHubProps {
  currentUserId: string;
  /** Every id the student's posts may be saved under (email, older user id). Defaults to currentUserId. */
  myUserIds?: string[];
  defaultDisplayName: string;
  posts: CarpoolPost[];
  loading: boolean;
  error: string | null;
  /** Requests sent this session that the post list may not include yet, by post id. */
  extraRequestsByPost: Record<string, CarpoolMatchRequest[]>;
  myRequests: MyCarpoolRequest[];
  notice: string | null;
  onDismissNotice: () => void;
  showCreateForm: boolean;
  onToggleCreateForm: () => void;
  onPostCreated: (post: CarpoolPost) => void;
  onRequestMatch: (post: CarpoolPost) => void;
  requestingPostId: string | null;
  onRespond: (requestId: string, status: RespondStatus) => void;
  respondingRequestId: string | null;
  selectedMatch: CarpoolPost | null;
  onSelectMatch: (post: CarpoolPost | null) => void;
  /** Reload the rides after an edit or delete (App: loadCarpoolPosts). */
  onPostsChanged?: () => void;
}

interface OpenChat {
  requestId: string;
  otherName: string;
  rideLabel: string;
  canSend: boolean;
}

type Filter = 'ALL' | 'DRIVER' | 'RIDER' | 'MINE';

const statCard: React.CSSProperties = { ...panel, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '4px' };

export const CarpoolHub: React.FC<CarpoolHubProps> = (props) => {
  const {
    currentUserId,
    posts,
    loading,
    error,
    extraRequestsByPost,
    myRequests,
    notice,
    onDismissNotice,
    showCreateForm,
    onToggleCreateForm,
    onPostCreated,
    onRequestMatch,
    requestingPostId,
    onRespond,
    respondingRequestId,
    selectedMatch,
    onSelectMatch,
  } = props;

  const [filter, setFilter] = useState<Filter>('ALL');
  const [editingPost, setEditingPost] = useState<CarpoolPost | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [chat, setChat] = useState<OpenChat | null>(null);
  const [hubMessage, setHubMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const rideLabelFor = (p: CarpoolPost) =>
    `${p.originArea} → ${p.destination} · ${formatRideDate(p.departureDate)} at ${formatRideTime(p.departureTime)}`;

  const startEdit = (post: CarpoolPost) => {
    setEditingPost(post);
    setHubMessage(null);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deletePost = async (post: CarpoolPost) => {
    const riders = (post.requests ?? []).filter((r) => r.status === 'ACCEPTED' || r.status === 'PENDING').length;
    const warning = riders > 0 ? ` ${riders} student${riders === 1 ? '' : 's'} who requested it will be told it was cancelled.` : '';
    if (!window.confirm(`Delete your ride ${rideLabelFor(post)}?${warning} This can't be undone.`)) return;
    setDeletingPostId(post.id);
    try {
      await carpoolApi.deletePost(post.id);
      setHubMessage({ kind: 'ok', text: 'Your ride was deleted.' });
      props.onPostsChanged?.();
    } catch (err) {
      setHubMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not delete the ride.' });
    } finally {
      setDeletingPostId(null);
    }
  };
  const [showPast, setShowPast] = useState(false);

  const myRequestStatusByPost = useMemo(() => {
    const map: Record<string, CarpoolRequestStatus> = {};
    for (const r of myRequests) if (r.status !== 'CANCELLED') map[r.postId] = r.status;
    return map;
  }, [myRequests]);

  const myIds = (props.myUserIds?.length ? props.myUserIds : [currentUserId]).map((x) => String(x || '').toLowerCase()).filter(Boolean);
  const isMine = (p: CarpoolPost) => myIds.includes(String(p.userId || '').toLowerCase());

  const upcoming = useMemo(() => posts.filter((p) => !isPastRide(p)), [posts]);
  const pastCount = posts.length - upcoming.length;

  const visible = useMemo(() => {
    return (showPast ? posts : upcoming)
      .filter((p) => (filter === 'ALL' ? true : filter === 'MINE' ? isMine(p) : p.role === filter))
      .sort((a, b) => {
        const pa = isPastRide(a) ? 1 : 0;
        const pb = isPastRide(b) ? 1 : 0;
        return pa - pb || rideStartsAt(a) - rideStartsAt(b);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posts, upcoming, filter, showPast, currentUserId]);

  const stats = {
    rides: upcoming.length,
    seats: upcoming.filter((p) => p.role === 'DRIVER').reduce((sum, p) => sum + Math.max(0, p.availableSeats), 0),
    waiting: posts.filter(isMine).reduce((n, p) => n + (p.requests ?? []).filter((r) => r.status === 'PENDING').length, 0),
  };

  const requestsFor = (post: CarpoolPost) => [
    ...(post.requests ?? []),
    ...(extraRequestsByPost[post.id] ?? []).filter((extra) => !(post.requests ?? []).some((r) => r.requestId === extra.requestId)),
  ];

  const filters: { value: Filter; label: string }[] = [
    { value: 'ALL', label: 'All' },
    { value: 'DRIVER', label: 'Offering rides' },
    { value: 'RIDER', label: 'Need rides' },
    { value: 'MINE', label: 'My posts' },
  ];

  return (
    <div style={{ fontFamily: FONT, color: C.text, display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Page header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '16px', flexWrap: 'wrap' }}>
        <div>
          <p style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: C.amber, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Commute together
          </p>
          <h2 style={{ margin: '4px 0 0', fontSize: '30px', fontWeight: 800, color: C.ink, letterSpacing: '-0.02em' }}>Campus Carpool</h2>
          <p style={{ margin: '6px 0 0', fontSize: '16px', color: C.muted, maxWidth: '560px', lineHeight: 1.5 }}>
            Share rides to CSULB with other verified students. Find a match, post your own ride, and manage requests in one place.
          </p>
        </div>
        <button type="button" onClick={onToggleCreateForm} style={showCreateForm ? { ...secondaryButton(), height: '40px' } : primaryButton()}>
          {showCreateForm ? 'Close' : '+ Post a ride'}
        </button>
      </div>

      {/* At a glance */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: '14px' }}>
        <div style={statCard}>
          <span style={{ fontSize: '14px', fontWeight: 600, color: C.muted }}>Upcoming rides</span>
          <span style={{ fontSize: '28px', fontWeight: 800, color: C.ink }}>{stats.rides}</span>
        </div>
        <div style={statCard}>
          <span style={{ fontSize: '14px', fontWeight: 600, color: C.muted }}>Open seats</span>
          <span style={{ fontSize: '28px', fontWeight: 800, color: C.ink }}>{stats.seats}</span>
        </div>
        <div style={statCard}>
          <span style={{ fontSize: '14px', fontWeight: 600, color: C.muted }}>Requests waiting on you</span>
          <span style={{ fontSize: '28px', fontWeight: 800, color: stats.waiting > 0 ? C.amber : C.ink }}>{stats.waiting}</span>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '12px 16px', borderRadius: '12px', background: C.blueSoft, color: C.blue, fontSize: '16px', fontWeight: 600 }}
        >
          <span>{notice}</span>
          <button type="button" onClick={onDismissNotice} aria-label="Dismiss" style={{ background: 'none', border: 'none', color: C.blue, cursor: 'pointer', fontSize: '18px', fontWeight: 700 }}>
            ×
          </button>
        </div>
      )}

      {hubMessage && (
        <div
          role="status"
          style={{ padding: '12px 16px', borderRadius: '12px', fontSize: '16px', fontWeight: 600, background: hubMessage.kind === 'ok' ? C.greenSoft : C.redSoft, color: hubMessage.kind === 'ok' ? C.green : C.red }}
        >
          {hubMessage.text}
        </div>
      )}

      {editingPost && (
        <CarpoolPostForm
          key={editingPost.id}
          userId={currentUserId || 'guest'}
          editingPost={editingPost}
          onSuccess={() => {
            setEditingPost(null);
            setHubMessage({ kind: 'ok', text: 'Your ride was updated.' });
            props.onPostsChanged?.();
          }}
          onCancel={() => setEditingPost(null)}
        />
      )}

      {showCreateForm && !editingPost && (
        <CarpoolPostForm userId={currentUserId || 'guest'} defaultDisplayName={props.defaultDisplayName} onSuccess={onPostCreated} onCancel={onToggleCreateForm} />
      )}

      {chat && (
        <CarpoolChat
          key={chat.requestId}
          requestId={chat.requestId}
          otherName={chat.otherName}
          rideLabel={chat.rideLabel}
          canSend={chat.canSend}
          onClose={() => setChat(null)}
        />
      )}

      <CarpoolMatchSearch
        currentUserId={currentUserId}
        initialDestination="CSULB"
        onSelectMatch={(m) => onSelectMatch(m)}
        onRequestMatch={onRequestMatch}
        requestingPostId={requestingPostId}
        myRequestStatusByPost={myRequestStatusByPost}
      />

      {selectedMatch && (
        <div style={{ ...panel, padding: '16px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', borderColor: '#BFDBFE', background: C.blueSoft }}>
          <div style={{ fontSize: '16px', color: C.ink, lineHeight: 1.6 }}>
            <strong>{splitDisplayName(selectedMatch.displayName, selectedMatch.verified).name}</strong> · {selectedMatch.role === 'DRIVER' ? 'Driver' : 'Rider'}
            <br />
            {selectedMatch.originArea} → {selectedMatch.destination} · {formatRideDate(selectedMatch.departureDate)} at {formatRideTime(selectedMatch.departureTime)}
            {selectedMatch.role === 'DRIVER' ? ` · ${selectedMatch.availableSeats} open seat${selectedMatch.availableSeats === 1 ? '' : 's'}` : ''}
          </div>
          <button type="button" onClick={() => onSelectMatch(null)} style={secondaryButton()}>
            Close
          </button>
        </div>
      )}

      {/* My requests */}
      {myRequests.length > 0 && (
        <section style={panel} aria-labelledby="carpool-my-requests">
          <h3 id="carpool-my-requests" style={{ ...sectionTitle, marginBottom: '12px' }}>
            My ride requests
          </h3>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {myRequests.map((req, i) => {
              const s = STATUS_STYLE[req.status];
              return (
                <li
                  key={req.requestId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    flexWrap: 'wrap',
                    padding: '12px 0',
                    borderTop: i === 0 ? 'none' : `1px solid ${C.line}`,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '16px', fontWeight: 600, color: C.ink }}>
                      {req.post ? `${req.post.originArea} → ${req.post.destination}` : 'This post was removed'}
                    </div>
                    {req.post && (
                      <div style={{ fontSize: '15px', color: C.muted, marginTop: '2px' }}>
                        with {splitDisplayName(req.post.displayName).name} · {formatRideDate(req.post.departureDate)} at {formatRideTime(req.post.departureTime)}
                      </div>
                    )}
                    {req.status === 'DECLINED' && (
                      <div style={{ fontSize: '15px', color: C.muted, marginTop: '2px' }}>Search above to find another match.</div>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={pill(s.bg, s.fg)}>{s.label}</span>
                    {req.post && (req.status === 'PENDING' || req.status === 'ACCEPTED') && (
                      <button
                        type="button"
                        onClick={() =>
                          setChat({
                            requestId: req.requestId,
                            otherName: splitDisplayName(req.post!.displayName).name,
                            rideLabel: rideLabelFor(req.post!),
                            canSend: true,
                          })
                        }
                        style={secondaryButton()}
                      >
                        💬 Message
                      </button>
                    )}
                    {req.status === 'PENDING' && (
                      <button
                        type="button"
                        disabled={respondingRequestId === req.requestId}
                        onClick={() => onRespond(req.requestId, 'CANCELLED')}
                        style={secondaryButton(respondingRequestId === req.requestId)}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* All rides */}
      <section aria-labelledby="carpool-all-rides">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
          <h3 id="carpool-all-rides" style={sectionTitle}>
            All rides
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <div style={{ ...segmentedTrack, flexWrap: 'wrap', maxWidth: '100%' }} role="tablist" aria-label="Filter rides">
              {filters.map((f) => (
                <button key={f.value} type="button" role="tab" aria-selected={filter === f.value} onClick={() => setFilter(f.value)} style={segmented(filter === f.value)}>
                  {f.label}
                </button>
              ))}
            </div>
            {pastCount > 0 && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '15px', color: C.muted, cursor: 'pointer' }}>
                <input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} style={{ accentColor: C.navy }} />
                Show past rides ({pastCount})
              </label>
            )}
          </div>
        </div>

        {loading ? (
          <p style={{ fontSize: '16px', color: C.muted }}>Loading rides…</p>
        ) : error ? (
          <p role="alert" style={{ fontSize: '16px', color: C.red, fontWeight: 600 }}>
            {error}
          </p>
        ) : visible.length === 0 ? (
          <div style={{ ...panel, textAlign: 'center', padding: '36px 22px' }}>
            <div style={{ fontSize: '17px', fontWeight: 700, color: C.ink }}>
              {filter === 'MINE' ? "You haven't posted a ride yet" : 'No upcoming rides here yet'}
            </div>
            <p style={{ margin: '6px 0 16px', fontSize: '16px', color: C.muted }}>
              {pastCount > 0 && !showPast ? 'Older rides are hidden. ' : ''}Be the first: post a ride and other students can find you.
            </p>
            {!showCreateForm && (
              <button type="button" onClick={onToggleCreateForm} style={primaryButton()}>
                + Post a ride
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: '16px' }}>
            {visible.map((post) => {
              const mine = isMine(post);
              return (
                <CarpoolProfileCard
                  key={post.id}
                  post={post}
                  isOwnPost={mine}
                  requests={mine ? requestsFor(post) : []}
                  onRespond={onRespond}
                  respondingRequestId={respondingRequestId}
                  onRequestMatch={mine ? undefined : onRequestMatch}
                  isRequesting={requestingPostId === post.id}
                  myRequestStatus={mine ? null : myRequestStatusByPost[post.id] ?? null}
                  onEdit={mine ? startEdit : undefined}
                  onDelete={mine ? deletePost : undefined}
                  deleting={deletingPostId === post.id}
                  onMessage={
                    mine
                      ? (r, p) =>
                          setChat({
                            requestId: r.requestId,
                            otherName: r.requesterName,
                            rideLabel: rideLabelFor(p),
                            canSend: r.status === 'PENDING' || r.status === 'ACCEPTED',
                          })
                      : undefined
                  }
                />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default CarpoolHub;
