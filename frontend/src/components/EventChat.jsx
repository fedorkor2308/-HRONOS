import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import dayjs from 'dayjs';
import {
  getEventMessages, sendEventMessage, deleteEventMessage,
  getSharedEventMessages, sendSharedEventMessage, deleteSharedEventMessage,
} from '../api/events';
import { errorText } from '../api/client';


const POLL_MS = 2500;


function formatMsgTime(iso) {
  const d = dayjs(iso);
  return d.isSame(dayjs(), 'day') ? d.format('HH:mm') : d.format('D MMM, HH:mm');
}


function EventChat({ eventId, shareToken }) {
  const { user } = useSelector((state) => state.auth);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef(null);
  const prevCount = useRef(0);

  const load = useCallback(async () => {
    const data = eventId ? await getEventMessages(eventId) : await getSharedEventMessages(shareToken);
    return data;
  }, [eventId, shareToken]);

  useEffect(() => {
    let active = true;
    const fetchOnce = async (initial) => {
      try {
        const data = await load();
        if (!active) return;
        setMessages(data);
        setError('');
        if (initial) setLoading(false);
      }
      catch (err) {
        if (!active) return;
        if (initial) {
          setError(errorText(err));
          setLoading(false);
        }
      }
    };

    setLoading(true);
    prevCount.current = 0;
    fetchOnce(true);
    const timer = setInterval(() => fetchOnce(false), POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    if (messages.length > prevCount.current && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
    prevCount.current = messages.length;
  }, [messages]);

  const onSend = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    setError('');
    try {
      const created = eventId ? await sendEventMessage(eventId, body) : await sendSharedEventMessage(shareToken, body);
      setMessages((prev) => (prev.some((m) => m._id === created._id) ? prev : [...prev, created]));
      setText('');
    }
    catch (err) {
      setError(errorText(err));
    }
    finally {
      setSending(false);
    }
  };

  const onDelete = async (messageId) => {
    setError('');
    try {
      if (eventId) await deleteEventMessage(eventId, messageId);
      else await deleteSharedEventMessage(shareToken, messageId);
      setMessages((prev) => prev.filter((m) => m._id !== messageId));
    }
    catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <div className="event-chat">
      <div className="chat-head">
        <h3>Chat</h3>
        <span className="muted chat-count">{messages.length}</span>
      </div>

      <div className="chat-list" ref={listRef}>
        {loading && <p className="muted chat-empty">Loading chat...</p>}
        {!loading && messages.length === 0 && (
          <p className="muted chat-empty">No messages yet. Start the discussion.</p>
        )}
        {!loading && messages.map((msg) => {
          const isMe = msg.sender?._id === user?._id;
          return (
            <div key={msg._id} className={`chat-msg${isMe ? ' is-me' : ''}`}>
              <div className="chat-msg-meta">
                <span className="chat-sender">{msg.sender?.fullName || msg.sender?.login || 'User'}</span>
                <span className="chat-time">{formatMsgTime(msg.createdAt)}</span>
                {msg.canDelete && (
                  <button
                    type="button"
                    className="chat-del"
                    onClick={() => onDelete(msg._id)}
                    aria-label="Delete message"
                    title="Delete message"
                  >
                    ×
                  </button>
                )}
              </div>
              <p className="chat-text">{msg.text}</p>
            </div>
          );
        })}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}

      <form className="chat-form" onSubmit={onSend} noValidate>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a message..."
          maxLength={1000}
          aria-label="Chat message"
        />
        <button type="submit" className="btn btn-compact" disabled={sending || !text.trim()}>
          {sending ? '...' : 'Send'}
        </button>
      </form>
    </div>
  );
}


export default EventChat;
