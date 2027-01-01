// src/components/CarpoolChat.tsx
// UC #11: messages between a rider and the student who posted the ride
// (pickup spot, running late…). Only those two can read or send. Refreshes every 5 seconds.
import React, { useEffect, useRef, useState } from 'react';
import { carpoolApi, type CarpoolChatMessage } from '../phase2/services/carpool.service';
import { C, FONT, fieldInput, panel, primaryButton, secondaryButton } from './carpoolUi';

interface CarpoolChatProps {
  requestId: string;
  /** Who you're talking to, e.g. "Jordan M." */
  otherName: string;
  /** Short ride summary for the header. */
  rideLabel: string;
  /** Pending and confirmed requests can be messaged; declined and cancelled ones are read-only. */
  canSend: boolean;
  onClose: () => void;
}

const REFRESH_MS = 5000;

function timeLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
}

export const CarpoolChat: React.FC<CarpoolChatProps> = ({ requestId, otherName, rideLabel, canSend, onClose }) => {
  const [messages, setMessages] = useState<CarpoolChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const load = async (first: boolean) => {
      try {
        const rows = await carpoolApi.listMessages(requestId);
        if (!active) return;
        setMessages(rows);
        setError(null);
      } catch (err) {
        if (active && first) setError(err instanceof Error ? err.message : 'Could not load messages.');
      } finally {
        if (active && first) setLoading(false);
      }
    };
    load(true);
    const timer = setInterval(() => load(false), REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [requestId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    setError(null);
    try {
      const sent = await carpoolApi.sendMessage(requestId, text);
      setMessages((prev) => [...prev, sent]);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section style={{ ...panel, fontFamily: FONT, display: 'flex', flexDirection: 'column', gap: '12px' }} aria-label={`Messages with ${otherName}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: C.ink }}>💬 {otherName}</h3>
          <p style={{ margin: '4px 0 0', fontSize: '15px', color: C.muted }}>{rideLabel}</p>
        </div>
        <button type="button" onClick={onClose} style={secondaryButton()}>
          Close
        </button>
      </div>

      <div
        ref={listRef}
        style={{
          maxHeight: '320px',
          minHeight: '120px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          padding: '12px',
          background: C.canvas,
          borderRadius: '12px',
        }}
      >
        {loading ? (
          <p style={{ margin: 0, fontSize: '15px', color: C.muted }}>Loading messages…</p>
        ) : messages.length === 0 ? (
          <p style={{ margin: 0, fontSize: '15px', color: C.muted }}>
            No messages yet. Agree on a pickup spot or share if you're running late.
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} style={{ alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '80%' }}>
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: '14px',
                  background: m.mine ? C.navy : C.surface,
                  color: m.mine ? '#FFFFFF' : C.ink,
                  border: m.mine ? 'none' : `1px solid ${C.line}`,
                  fontSize: '16px',
                  lineHeight: 1.4,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {m.text}
              </div>
              <div style={{ fontSize: '13px', color: C.faint, marginTop: '2px', textAlign: m.mine ? 'right' : 'left' }}>
                {m.mine ? 'You' : otherName} · {timeLabel(m.createdAt)}
              </div>
            </div>
          ))
        )}
      </div>

      {error && (
        <p role="alert" style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: C.red }}>
          {error}
        </p>
      )}

      {canSend ? (
        <form onSubmit={send} style={{ display: 'flex', gap: '8px' }}>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a message…"
            maxLength={500}
            aria-label="Message"
            style={{ ...fieldInput, flex: 1 }}
          />
          <button type="submit" disabled={sending || !draft.trim()} style={primaryButton(sending || !draft.trim())}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </form>
      ) : (
        <p style={{ margin: 0, fontSize: '15px', color: C.muted }}>This request is closed, so you can read but not send messages.</p>
      )}
    </section>
  );
};

export default CarpoolChat;
