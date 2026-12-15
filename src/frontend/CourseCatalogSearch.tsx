// src/frontend/CourseCatalogSearch.tsx
// UC #3 steps 2–6: search the course catalog, pick a course, pick a section, "Add class".
import React, { useEffect, useState } from 'react';

function parseTimeToMinutes(time: string): number | null {
  if (!time) return null;
  const match = time.trim().match(/^(\d{1,2}):(\d{2})(?:\s*([AaPp][Mm]))?$/);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59) return null;

  const meridiem = match[3]?.toUpperCase();
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === 'PM' && hours !== 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
  } else if (hours > 23) {
    return null;
  }

  return hours * 60 + minutes;
}

interface CatalogSection {
  section: string;
  classNumber: string;
  days: string[];
  startTime: string;
  endTime: string;
  building: string;
  room: string;
  instructor: string;
}

interface CatalogCourse {
  code: string;
  subject: string;
  title: string;
  units: number;
  sections: CatalogSection[];
}

export interface ScheduledCourse {
  code: string;
  days: string[] | string;
  startTime: string;
  endTime: string;
}

function normalizeDays(days: string[] | string): string[] {
  const list = Array.isArray(days) ? days : String(days || '').split(/[,\s]+/);
  return list.map((d) => d.trim().slice(0, 2).toLowerCase()).filter(Boolean);
}

/** Finds a class already on the schedule that meets at the same time as this section. */
export function findTimeConflict(section: CatalogSection, schedule: ScheduledCourse[]): ScheduledCourse | undefined {
  const s1 = parseTimeToMinutes(section.startTime);
  const e1 = parseTimeToMinutes(section.endTime);
  if (s1 === null || e1 === null) return undefined;
  const days = new Set(normalizeDays(section.days));
  return schedule.find((c) => {
    const s2 = parseTimeToMinutes(c.startTime);
    const e2 = parseTimeToMinutes(c.endTime);
    if (s2 === null || e2 === null) return false;
    return normalizeDays(c.days).some((d) => days.has(d)) && s1 < e2 && e1 > s2;
  });
}

function to12h(time: string): string {
  const mins = parseTimeToMinutes(time);
  if (mins === null) return time;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

export const CourseCatalogSearch: React.FC<{
  existingCourses: ScheduledCourse[];
  onAdded: () => void;
  onClose?: () => void;
}> = ({ existingCourses, onAdded, onClose }) => {
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [results, setResults] = useState<CatalogCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ q: query, subject });
        const res = await fetch(`/api/v1/courses/catalog?${params.toString()}`, { signal: controller.signal });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load the course catalog.');
        setResults(Array.isArray(data.courses) ? data.courses : []);
        if (Array.isArray(data.subjects)) setSubjects(data.subjects);
      } catch (err: any) {
        if (err?.name !== 'AbortError') setError(err?.message || 'Failed to load the course catalog.');
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, subject]);

  const handleAdd = async (course: CatalogCourse, section: CatalogSection) => {
    const key = `${course.code}-${section.section}`;
    setAddingKey(key);
    setMessage(null);
    try {
      const token = localStorage.getItem('sso_token');
      const res = await fetch('/api/schedules/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          code: course.code,
          name: course.title,
          days: section.days,
          startTime: section.startTime,
          endTime: section.endTime,
          building: section.building,
          room: section.room,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to add class.');
      setMessage(`✅ Added ${course.code} (section ${section.section}). Keep adding classes until your schedule is complete.`);
      onAdded();
    } catch (err: any) {
      setMessage(`⚠️ ${err?.message || 'Failed to add class.'}`);
    } finally {
      setAddingKey(null);
    }
  };

  const alreadyAdded = (code: string) =>
    existingCourses.some((c) => c.code.trim().toUpperCase() === code.toUpperCase());

  return (
    <div style={{ background: '#FFFFFF', padding: '1.5rem', borderRadius: '1.25rem', marginBottom: '20px', border: '1px solid #E5E7EB' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <h3 style={{ margin: 0, color: '#111827', fontSize: '18px', fontWeight: 800 }}>📚 Add Class from Course Catalog</h3>
        {onClose && (
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', fontWeight: 800, color: '#6B7280', cursor: 'pointer' }}>
            ✕ Close
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedCode(null);
          }}
          placeholder="Search by course code or title (e.g. CECS 323 or Database)"
          aria-label="Search courses"
          style={{ flex: 1, minWidth: '220px', padding: '10px 12px', borderRadius: '0.75rem', border: '1.5px solid #D1D5DB', fontSize: '14px' }}
        />
        <select
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            setSelectedCode(null);
          }}
          aria-label="Subject"
          style={{ padding: '10px 12px', borderRadius: '0.75rem', border: '1.5px solid #D1D5DB', fontSize: '14px' }}
        >
          <option value="">All subjects</option>
          {subjects.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {message && (
        <p role="status" style={{ margin: '0 0 10px', fontSize: '13px', fontWeight: 700, color: message.startsWith('✅') ? '#065F46' : '#B91C1C' }}>
          {message}
        </p>
      )}
      {error && <p role="alert" style={{ color: '#B91C1C', fontSize: '13px', fontWeight: 700 }}>{error}</p>}
      {loading && results.length === 0 && <p style={{ fontSize: '13px', color: '#6B7280' }}>Searching the catalog…</p>}

      {/* Ext. 1a */}
      {!loading && !error && results.length === 0 && (
        <p role="status" style={{ fontSize: '13px', color: '#6B7280' }}>
          No classes found for "{query.trim() || subject}". Check the course code, try a word from the title, or pick a subject to browse the full list.
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '420px', overflowY: 'auto' }}>
        {results.map((course) => {
          const open = selectedCode === course.code;
          return (
            <div key={course.code} style={{ border: '1px solid #E5E7EB', borderRadius: '0.8rem', background: open ? '#F9FAFB' : '#FFFFFF' }}>
              <button
                type="button"
                onClick={() => setSelectedCode(open ? null : course.code)}
                aria-expanded={open}
                style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '12px 14px', cursor: 'pointer', font: 'inherit' }}
              >
                <strong style={{ color: '#002B49' }}>{course.code}</strong> — {course.title}{' '}
                <span style={{ fontSize: '12px', color: '#6B7280' }}>
                  ({course.units} units • {course.sections.length} section{course.sections.length === 1 ? '' : 's'})
                </span>
                {alreadyAdded(course.code) && (
                  <span style={{ marginLeft: '8px', fontSize: '11px', fontWeight: 800, color: '#059669' }}>✓ On your schedule</span>
                )}
              </button>
              {open && (
                <ul style={{ listStyle: 'none', margin: 0, padding: '0 14px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {course.sections.map((section) => {
                    const conflict = findTimeConflict(section, existingCourses.filter((c) => c.code.trim().toUpperCase() !== course.code.toUpperCase()));
                    const key = `${course.code}-${section.section}`;
                    return (
                      <li key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '0.6rem', padding: '8px 10px', fontSize: '13px' }}>
                        <span>
                          <strong>Sec {section.section}</strong> ({section.classNumber}) • {section.days.join('/')}{' '}
                          {to12h(section.startTime)}–{to12h(section.endTime)} • {section.building} {section.room} • {section.instructor}
                          {conflict && (
                            <span style={{ display: 'block', color: '#B45309', fontWeight: 700, fontSize: '12px' }}>
                              ⚠️ Overlaps {conflict.code} on your schedule
                            </span>
                          )}
                        </span>
                        <button
                          type="button"
                          disabled={addingKey === key}
                          onClick={() => handleAdd(course, section)}
                          style={{ background: '#FFC72C', color: '#111827', border: 'none', borderRadius: '0.6rem', padding: '7px 12px', fontWeight: 800, cursor: 'pointer', fontSize: '12px' }}
                        >
                          {addingKey === key ? 'Adding…' : alreadyAdded(course.code) ? 'Switch to this section' : '➕ Add class'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
