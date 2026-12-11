import React, { useEffect, useState } from 'react';
import { getActiveMarketplaceSession, buildMarketplaceHeaders } from './utils/marketplaceAuth.js';

export interface StudyGroupMemberItem {
  id: string;
  userId: string;
  joinedAt?: string;
  user?: { fullName?: string; name?: string; email?: string };
}

export interface StudyGroupItem {
  id: string;
  courseCode: string;
  title: string;
  description: string;
  mode: 'IN_PERSON' | 'REMOTE' | 'HYBRID';
  maxMembers: number;
  members?: StudyGroupMemberItem[];
}

async function parseJsonSafe(res: Response) {
  const rawText = await res.text();
  if (!rawText) return null;
  try {
    return JSON.parse(rawText);
  } catch {
    return { error: rawText };
  }
}

export function StudyGroupsView({
  currentUserEmail,
  onJoinedOrCreated,
}: {
  currentUserEmail: string;
  onJoinedOrCreated?: () => void;
}) {
  const [groups, setGroups] = useState<StudyGroupItem[]>([]);
  const [courseFilter, setCourseFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [courseCode, setCourseCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<'IN_PERSON' | 'REMOTE' | 'HYBRID'>('HYBRID');
  const [maxMembers, setMaxMembers] = useState(6);

  const session = getActiveMarketplaceSession();
  const resolvedEmail = (
    session?.email ||
    currentUserEmail ||
    'student@student.csulb.edu'
  ).trim();

  const loadGroups = async (code = courseFilter) => {
    setLoading(true);
    try {
      const query = code.trim() ? `?courseCode=${encodeURIComponent(code.trim())}` : '';
      const res = await fetch(`/api/v1/study-groups${query}`, {
        headers: buildMarketplaceHeaders(false),
      });
      const json = await parseJsonSafe(res);
      if (res.ok && json) {
        const list = Array.isArray(json.data)
          ? json.data
          : Array.isArray(json.groups)
            ? json.groups
            : Array.isArray(json)
              ? json
              : [];
        setGroups(list);
      } else {
        console.error('Failed to load study groups:', res.status, json?.error);
      }
    } catch (err) {
      console.error('Failed to load study groups:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGroups();
  }, []);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const res = await fetch('/api/v1/study-groups', {
        method: 'POST',
        headers: buildMarketplaceHeaders(true),
        body: JSON.stringify({
          courseCode: courseCode.trim(),
          title: title.trim(),
          description: description.trim(),
          mode,
          maxMembers: Number(maxMembers) || 6,
          creatorId: resolvedEmail,
          creatorEmail: resolvedEmail,
        }),
      });
      const json = await parseJsonSafe(res);
      if (!res.ok) {
        alert(json?.error || `Could not create study group (HTTP ${res.status}).`);
        return;
      }
      setCourseCode('');
      setTitle('');
      setDescription('');
      await loadGroups();
      onJoinedOrCreated?.();
    } catch {
      alert('Network error creating study group.');
    }
  };

  const handleJoinGroup = async (groupId: string) => {
    try {
      const res = await fetch('/api/v1/study-groups/join', {
        method: 'POST',
        headers: buildMarketplaceHeaders(true),
        body: JSON.stringify({
          groupId,
          userId: resolvedEmail,
          userEmail: resolvedEmail,
        }),
      });
      const json = await parseJsonSafe(res);
      if (!res.ok) {
        alert(json?.error || `Could not join study group (HTTP ${res.status}).`);
        return;
      }
      await loadGroups();
      onJoinedOrCreated?.();
    } catch {
      alert('Network error joining study group.');
    }
  };

  const handleLeaveGroup = async (groupId: string, groupTitle: string) => {
    if (!window.confirm(`Leave "${groupTitle}"? You can join again later if there is space.`)) {
      return;
    }
    try {
      const res = await fetch('/api/v1/study-groups/leave', {
        method: 'POST',
        headers: buildMarketplaceHeaders(true),
        body: JSON.stringify({
          groupId,
          userId: resolvedEmail,
          userEmail: resolvedEmail,
        }),
      });
      const json = await parseJsonSafe(res);
      if (!res.ok) {
        alert(json?.error || `Could not leave study group (HTTP ${res.status}).`);
        return;
      }
      await loadGroups();
      onJoinedOrCreated?.();
    } catch {
      alert('Network error leaving study group.');
    }
  };

  const handleDeleteGroup = async (groupId: string, groupTitle: string) => {
    if (!window.confirm(`Delete "${groupTitle}" for everyone? This removes the group and all its members and can't be undone.`)) {
      return;
    }
    try {
      const res = await fetch('/api/v1/study-groups/delete', {
        method: 'POST',
        headers: buildMarketplaceHeaders(true),
        body: JSON.stringify({
          groupId,
          userId: resolvedEmail,
          userEmail: resolvedEmail,
        }),
      });
      const json = await parseJsonSafe(res);
      if (!res.ok) {
        alert(json?.error || `Could not delete study group (HTTP ${res.status}).`);
        return;
      }
      await loadGroups();
      onJoinedOrCreated?.();
    } catch {
      alert('Network error deleting study group.');
    }
  };

  return (
    <div>
      <form
        onSubmit={handleCreateGroup}
        style={{
          background: '#FAF9F5',
          border: '1px solid #E5E7EB',
          borderRadius: '1rem',
          padding: '20px',
          marginBottom: '24px',
        }}
      >
        <h3 style={{ margin: '0 0 12px 0', color: '#002B49', fontWeight: '900' }}>
          📚 Create a Peer Study Group
        </h3>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '12px',
            marginBottom: '12px',
          }}
        >
          <input
            placeholder="Course Code (e.g. CECS 323)"
            value={courseCode}
            onChange={(e) => setCourseCode(e.target.value)}
            required
            style={{ padding: '10px 12px', borderRadius: '0.65rem', border: '1px solid #D1D5DB' }}
          />
          <input
            placeholder="Study Group Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            style={{ padding: '10px 12px', borderRadius: '0.65rem', border: '1px solid #D1D5DB' }}
          />
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'IN_PERSON' | 'REMOTE' | 'HYBRID')}
            style={{ padding: '10px 12px', borderRadius: '0.65rem', border: '1px solid #D1D5DB', background: '#FFF' }}
          >
            <option value="HYBRID">Hybrid</option>
            <option value="IN_PERSON">In Person</option>
            <option value="REMOTE">Remote</option>
          </select>
          <input
            type="number"
            min={2}
            max={25}
            value={maxMembers}
            onChange={(e) => setMaxMembers(Number(e.target.value))}
            placeholder="Max Members"
            style={{ padding: '10px 12px', borderRadius: '0.65rem', border: '1px solid #D1D5DB' }}
          />
        </div>
        <textarea
          rows={2}
          placeholder="Topics, meeting times, or library/ECS room preferences..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          style={{
            width: '100%',
            padding: '10px 12px',
            borderRadius: '0.65rem',
            border: '1px solid #D1D5DB',
            marginBottom: '12px',
            boxSizing: 'border-box',
          }}
        />
        <button
          type="submit"
          style={{
            background: '#002B49',
            color: '#FFC72C',
            border: 'none',
            borderRadius: '0.75rem',
            padding: '10px 18px',
            fontWeight: '800',
            cursor: 'pointer',
          }}
        >
          + Create Study Group
        </button>
      </form>

      <div style={{ display: 'flex', gap: '10px', marginBottom: '18px' }}>
        <input
          placeholder="Filter by course code (e.g. CECS 457)..."
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          style={{ flex: 1, padding: '10px 14px', borderRadius: '0.75rem', border: '1px solid #D1D5DB' }}
        />
        <button
          type="button"
          onClick={() => void loadGroups(courseFilter)}
          style={{
            background: '#FFC72C',
            color: '#002B49',
            border: 'none',
            borderRadius: '0.75rem',
            padding: '10px 16px',
            fontWeight: '800',
            cursor: 'pointer',
          }}
        >
          Filter
        </button>
      </div>

      {loading ? (
        <p style={{ color: '#6B7280' }}>Loading study groups...</p>
      ) : groups.length === 0 ? (
        <p style={{ color: '#6B7280' }}>No study groups match yet. Create one above.</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
          {groups.map((grp) => {
            const memberCount = grp.members?.length ?? 0;
            const isFull = memberCount >= grp.maxMembers;
            const alreadyJoined = Boolean(
              resolvedEmail &&
                grp.members?.some(
                  (m) =>
                    m.userId?.toLowerCase() === resolvedEmail.toLowerCase() ||
                    m.user?.email?.toLowerCase() === resolvedEmail.toLowerCase()
                )
            );

            // The creator is the member who joined first.
            const owner = [...(grp.members ?? [])].sort(
              (a, b) => new Date(a.joinedAt ?? 0).getTime() - new Date(b.joinedAt ?? 0).getTime()
            )[0];
            const isOwner = Boolean(
              owner &&
                resolvedEmail &&
                (owner.userId?.toLowerCase() === resolvedEmail.toLowerCase() ||
                  owner.user?.email?.toLowerCase() === resolvedEmail.toLowerCase())
            );

            return (
              <div
                key={grp.id}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #E5E7EB',
                  borderRadius: '1rem',
                  padding: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontWeight: '900', color: '#002B49', fontSize: '13px' }}>
                      {grp.courseCode}
                    </span>
                    <span style={{ fontSize: '11px', fontWeight: '800', color: '#0369A1' }}>
                      {grp.mode} • {memberCount}/{grp.maxMembers}
                    </span>
                  </div>
                  <h4 style={{ margin: '0 0 6px 0', color: '#111827', fontWeight: '800' }}>{grp.title}</h4>
                  <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: '#4B5563' }}>{grp.description}</p>
                </div>

                {alreadyJoined ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: '800', color: '#047857' }}>
                      {isOwner ? '★ You created this group' : "✓ You're a member of this group"}
                    </span>
                    {!isOwner && (
                    <button
                      type="button"
                      onClick={() => void handleLeaveGroup(grp.id, grp.title)}
                      style={{
                        width: '100%',
                        padding: '10px',
                        borderRadius: '0.75rem',
                        border: '2px solid #DC2626',
                        background: '#FFFFFF',
                        color: '#DC2626',
                        fontWeight: '800',
                        cursor: 'pointer',
                      }}
                    >
                      Leave Study Group
                    </button>
                    )}
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteGroup(grp.id, grp.title)}
                        style={{
                          width: '100%',
                          padding: '10px',
                          borderRadius: '0.75rem',
                          border: 'none',
                          background: '#DC2626',
                          color: '#FFFFFF',
                          fontWeight: '800',
                          cursor: 'pointer',
                        }}
                      >
                        Delete Study Group
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isFull}
                    onClick={() => void handleJoinGroup(grp.id)}
                    style={{
                      width: '100%',
                      padding: '10px',
                      borderRadius: '0.75rem',
                      border: 'none',
                      fontWeight: '800',
                      cursor: isFull ? 'not-allowed' : 'pointer',
                      background: isFull ? '#E5E7EB' : '#002B49',
                      color: isFull ? '#6B7280' : '#FFC72C',
                    }}
                  >
                    {isFull ? 'Group Full' : 'Join Study Group'}
                  </button>
                )}
                {memberCount === 0 && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteGroup(grp.id, grp.title)}
                    style={{
                      width: '100%',
                      marginTop: '8px',
                      padding: '8px',
                      borderRadius: '0.75rem',
                      border: '1px solid #DC2626',
                      background: '#FFFFFF',
                      color: '#DC2626',
                      fontWeight: '700',
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    Delete Empty Group
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}