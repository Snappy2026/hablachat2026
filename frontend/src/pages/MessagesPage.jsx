import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MessageCircle, Send, User, Sparkles, UserCheck, ArrowLeft } from 'lucide-react';
import { getSessions, getSessionMessages, getStreetActions, sendManualReply } from '../services/api';
import { wsService } from '../services/websocket';
import { useLanguage } from '../context/LanguageContext';

function formatDateTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function WhatsAppLogo({ className = 'w-4 h-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#25D366"
        d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"
      />
    </svg>
  );
}

function ChannelMark({ channel, size = 'md' }) {
  const raw = (channel || '').toLowerCase();
  if (raw === 'whatsapp' || raw === 'wa') {
    return (
      <span
        title="WhatsApp"
        aria-label="WhatsApp"
        className="inline-flex items-center justify-center"
      >
        <WhatsAppLogo className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      </span>
    );
  }
  return (
    <span className="text-[10px] text-[#ed87a5] uppercase font-semibold bg-[#351e2b] px-2 py-0.5 rounded-full border border-[#a75b75]/40">
      {channel || 'SMS'}
    </span>
  );
}

export default function MessagesPage({ focusSessionId = null, onFocusHandled, filterClientId = null, filterClientName = '', onClearFilter = () => {} }) {
  const { t } = useLanguage();
  const [sessions, setSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [replyContent, setReplyContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [streetActions, setStreetActions] = useState(null);
  const [sendingQuick, setSendingQuick] = useState(false);
  const selectedIdRef = useRef(null);
  const threadRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const openedSessionRef = useRef(null);

  useEffect(() => {
    selectedIdRef.current = selectedSession?.id ?? null;
  }, [selectedSession?.id]);

  const nearBottom = (el) => {
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };

  useEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    const opened = selectedSession?.id;
    if (opened && opened !== openedSessionRef.current) {
      openedSessionRef.current = opened;
      stickToBottomRef.current = true;
      el.scrollTop = el.scrollHeight;
      return;
    }
    if (stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, selectedSession?.id]);

  const fetchSessions = useCallback(async () => {
    try {
      const data = await getSessions(filterClientId);
      setSessions(data);
      const openId = selectedIdRef.current;
      if (openId) {
        const fresh = data.find((row) => row.id === openId);
        if (fresh) setSelectedSession((current) => (current && current.id === openId ? { ...current, ...fresh } : current));
      }
    } catch (err) {
      console.error('Error fetching sessions:', err);
    }
  }, [filterClientId]);

  const sameThread = (a, b) => {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    if (a.length === 0) return true;
    return a[0]?.id === b[0]?.id && a[a.length - 1]?.id === b[b.length - 1]?.id && a[a.length - 1]?.content === b[b.length - 1]?.content;
  };

  const messageCacheRef = useRef(new Map());

  const refreshOpenChat = useCallback(async (sessionId, { markRead = false, street = false } = {}) => {
    const msgs = await getSessionMessages(sessionId, { limit: 80, markRead });
    messageCacheRef.current.set(sessionId, msgs);
    setMessages((prev) => (sameThread(prev, msgs) ? prev : msgs));
    if (!street) return;
    const actions = await getStreetActions(sessionId);
    setStreetActions((prev) => {
      const nextShow = Boolean(actions?.show);
      const prevShow = Boolean(prev?.show);
      if (prevShow === nextShow && (prev?.door_message || '') === (actions?.door_message || '')) return prev;
      return actions;
    });
  }, []);

  useEffect(() => {
    setSelectedSession(null);
    fetchSessions();
  }, [filterClientId, fetchSessions]);

  useEffect(() => {
    if (!focusSessionId) return undefined;
    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const [sessionResult, messageResult] = await Promise.allSettled([
          getSessions(filterClientId),
          getSessionMessages(focusSessionId, { limit: 80, markRead: true }),
        ]);
        if (cancelled) return;

        const data = sessionResult.status === 'fulfilled' && Array.isArray(sessionResult.value)
          ? sessionResult.value
          : [];
        setSessions(data);

        const sess = data.find((item) => item.id === focusSessionId);
        if (!sess) return;

        setSelectedSession(sess);
        setMessages(messageResult.status === 'fulfilled' && Array.isArray(messageResult.value)
          ? messageResult.value
          : []);
        try {
          setStreetActions(await getStreetActions(focusSessionId));
        } catch (streetErr) {
          console.error('Error loading street actions:', streetErr);
          setStreetActions(null);
        }
      } catch (err) {
        console.error('Error opening booking chat:', err);
      } finally {
        if (!cancelled) {
          setLoading(false);
          onFocusHandled?.();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [focusSessionId]);

  const handleSelectSession = async (sess) => {
    setSelectedSession(sess);
    setStreetActions(null);
    const cached = messageCacheRef.current.get(sess.id);
    if (cached?.length) {
      setMessages(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const [msgs, actions] = await Promise.all([
        getSessionMessages(sess.id, { limit: 80, markRead: true }),
        getStreetActions(sess.id),
      ]);
      messageCacheRef.current.set(sess.id, msgs);
      setMessages(msgs);
      setStreetActions(actions);
    } catch (err) {
      console.error('Error fetching messages:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const loadLive = async ({ withChat = true, street = false } = {}) => {
      if (document.hidden) return;
      await fetchSessions();
      const openId = selectedIdRef.current;
      if (!openId || !withChat) return;
      try {
        await refreshOpenChat(openId, { markRead: false, street });
      } catch (err) {
        console.error('Error refreshing chat:', err);
      }
    };

    // Was 2.5s full history + street actions — that kept the API cold and the UI busy.
    const interval = setInterval(() => loadLive({ withChat: true, street: false }), 10000);
    const onVisibility = () => {
      if (!document.hidden) loadLive({ withChat: true, street: true });
    };
    document.addEventListener('visibilitychange', onVisibility);

    const unsubscribe = wsService.subscribe((msg) => {
      if (msg.event === 'MESSAGE_RECEIVED' || msg.event === 'MESSAGE_SENT' || msg.event === 'STREET_ARRIVAL' || msg.event === 'SAFETY_REPORT') {
        loadLive({ withChat: true, street: msg.event === 'STREET_ARRIVAL' });
      }
    });

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [fetchSessions, refreshOpenChat]);

  const handleSendManualReply = async (e) => {
    e.preventDefault();
    if (!replyContent.trim() || !selectedSession) return;

    const content = replyContent;
    setReplyContent('');
    stickToBottomRef.current = true;

    try {
      await sendManualReply(selectedSession.id, content);
      const [msgs, actions] = await Promise.all([
        getSessionMessages(selectedSession.id, { limit: 80, markRead: false }),
        getStreetActions(selectedSession.id),
      ]);
      messageCacheRef.current.set(selectedSession.id, msgs);
      setMessages(msgs);
      setStreetActions(actions);
    } catch (err) {
      console.error('Error sending manual reply:', err);
    }
  };

  const handleQuickReply = async (content) => {
    if (!selectedSession || sendingQuick) return;
    stickToBottomRef.current = true;
    setSendingQuick(true);
    try {
      await sendManualReply(selectedSession.id, content);
      const [msgs, actions] = await Promise.all([
        getSessionMessages(selectedSession.id, { limit: 80, markRead: false }),
        getStreetActions(selectedSession.id),
      ]);
      messageCacheRef.current.set(selectedSession.id, msgs);
      setMessages(msgs);
      setStreetActions(actions);
    } catch (err) {
      console.error('Error sending street reply:', err);
    } finally {
      setSendingQuick(false);
    }
  };

  if (selectedSession) {
    return (
      <div className="flex flex-col h-[calc(100vh-140px)] pb-16">
        {/* Chat Header */}
        <div className="glass-panel p-3 rounded-2xl border border-[#49303d] flex items-center gap-3 mb-3">
          <button
            onClick={() => {
              setSelectedSession(null);
              setStreetActions(null);
            }}
            className="p-1.5 text-[#bfb0b9] hover:text-[#fff5f7] rounded-lg hover:bg-[#351e2b]"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h3 className="font-bold text-[#fff5f7] text-sm">{selectedSession.client_name || 'Client'}</h3>
            <p className="text-[11px] text-[#bfb0b9] font-mono flex items-center gap-1.5">
              <span>{selectedSession.phone_number}</span>
              <span className="text-[#8f7d87]">•</span>
              <ChannelMark channel={selectedSession.channel} />
            </p>
            {selectedSession.safety_report && (
              <p className={`flex items-center gap-1.5 text-[11px] font-semibold ${selectedSession.safety_report.startsWith('Report') ? 'text-rose-300' : 'text-emerald-300'}`}>
                <img src="/client-verifications.png" alt="" className="h-4 w-auto" />
                <span>Client Verifications · {selectedSession.safety_report}</span>
              </p>
            )}
          </div>
        </div>

        {/* Message Timeline */}
        <div
          ref={threadRef}
          onScroll={() => {
            stickToBottomRef.current = nearBottom(threadRef.current);
          }}
          className="flex-1 overflow-y-auto space-y-3 p-2 no-scrollbar"
        >
          {loading ? (
            <div className="text-center text-xs text-slate-400 py-8">{t('common.loading')}</div>
          ) : (
            messages.map((m) => {
              const isClient = m.sender === 'client';
              const isBot = m.sender === 'bot';
              const isManager = m.sender === 'manager';

              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isClient ? 'items-start' : 'items-end'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed ${
                      isClient
                        ? 'bg-[#2a202c] text-[#fff5f7] border border-[#49303d] rounded-tl-none'
                        : isBot
                        ? 'bg-[#4d2b42] text-[#fff5f7] border border-[#a75b75]/50 rounded-tr-none'
                        : 'bg-[#351e2b] text-[#fff5f7] border border-[#ed87a5]/40 rounded-tr-none'
                    }`}
                  >
                    {/* Sender Header */}
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold mb-1 opacity-80">
                      {isClient && <User className="w-3 h-3 text-[#bfb0b9]" />}
                      {isBot && <Sparkles className="w-3 h-3 text-[#ed87a5]" />}
                      {isManager && <UserCheck className="w-3 h-3 text-[#f5a9bf]" />}
                      <span>{isClient ? 'Client' : isBot ? 'HablaChat AI' : 'Manager Override'}</span>
                    </div>

                    <p>{m.content}</p>

                    {/* Footer Status Tag */}
                    <div className="flex items-center justify-end gap-1.5 text-[9px] mt-1">
                      <span className="opacity-60">{formatDateTime(m.timestamp)}</span>
                      {!isClient && (() => {
                        const st = (m.status || '').toLowerCase();
                        const ageMs = m.timestamp ? Date.now() - new Date(m.timestamp).getTime() : 0;
                        if (st === 'failed') {
                          return <span className="font-semibold text-rose-300">Failed</span>;
                        }
                        if (st === 'queued' && ageMs > 30000) {
                          return <span className="font-semibold text-amber-300">Waiting on SIM phone…</span>;
                        }
                        if (st === 'queued') {
                          return <span className="font-semibold text-amber-200/90">Queued</span>;
                        }
                        if (m.twilio_sid || st === 'sent') {
                          return <span className="opacity-60 font-mono">✓✓</span>;
                        }
                        return null;
                      })()}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {streetActions?.show && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={sendingQuick}
              onClick={() => handleQuickReply(streetActions.wait_message)}
              className="w-fit max-w-full rounded-full border border-amber-400/70 bg-amber-500 px-3.5 py-1.5 text-left text-xs font-bold text-[#1a1208] shadow-sm hover:bg-amber-400 disabled:opacity-50"
            >
              {streetActions.wait_message}
            </button>
            <button
              type="button"
              disabled={sendingQuick}
              onClick={() => handleQuickReply(streetActions.door_message)}
              className="w-fit max-w-full rounded-full border border-emerald-400/70 bg-emerald-500 px-3.5 py-1.5 text-left text-xs font-bold text-[#06210f] shadow-sm hover:bg-emerald-400 disabled:opacity-50"
            >
              {streetActions.door_message}
            </button>
          </div>
        )}

        {/* Input Bar */}
        <form onSubmit={handleSendManualReply} className="mt-2 glass-panel p-2 rounded-2xl border border-[#49303d] flex gap-2">
          <input
            type="text"
            value={replyContent}
            onChange={(e) => setReplyContent(e.target.value)}
            placeholder={t('messages.typeMessage')}
            className="flex-1 bg-[#100a0e] border border-[#49303d] rounded-xl px-3 py-2 text-xs text-[#fff5f7] placeholder-[#bfb0b9]/60 focus:outline-none focus:border-[#ed87a5]"
          />
          <button
            type="submit"
            disabled={!replyContent.trim()}
            className="hc-primary disabled:opacity-50 p-2.5 rounded-xl transition"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-20">
      <div className="glass-panel p-4 rounded-2xl border border-[#49303d]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="hc-serif font-semibold text-lg text-[#fff5f7] flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-[#ed87a5]" />
              <span>{filterClientName ? `${filterClientName}'s chats` : t('messages.title')}</span>
            </h2>
            <p className="text-xs text-[#bfb0b9] mt-0.5">
              {filterClientName ? 'Conversations that arrived on her line' : t('messages.noChatSelected')}
            </p>
          </div>
          {filterClientId && (
            <button
              type="button"
              onClick={onClearFilter}
              className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-[#49303d] text-[#fff5f7] bg-[#241722] flex-shrink-0"
            >
              All chats
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        {sessions.length === 0 ? (
          <div className="text-center py-8 text-xs text-[#bfb0b9]">
            {filterClientName ? `No chats for ${filterClientName} yet` : t('messages.noClientsFound')}
          </div>
        ) : (
          sessions.map((sess) => (
            <button
              key={sess.id}
              onClick={() => handleSelectSession(sess)}
              className="w-full text-left glass-card p-3.5 rounded-2xl border border-[#49303d] hover:border-[#ed87a5]/70 transition flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#382330] border border-[#573847] flex items-center justify-center font-bold text-[#fff5f7] text-sm">
                  {sess.client_name?.charAt(0) || 'C'}
                </div>
                <div>
                  <h4 className="font-bold text-xs text-[#fff5f7]">{sess.client_name || 'Client'}</h4>
                  <p className="text-[11px] text-[#bfb0b9] font-mono">{sess.phone_number}</p>
                  {sess.safety_report && (
                    <p className={`flex items-center gap-1 text-[10px] font-semibold ${sess.safety_report.startsWith('Report') ? 'text-rose-300' : 'text-emerald-300'}`}>
                      <img src="/client-verifications.png" alt="" className="h-3.5 w-auto" />
                      <span>Client Verifications · {sess.safety_report}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="text-right flex flex-col items-end gap-1">
                <ChannelMark channel={sess.channel} size="sm" />
                <p className="text-[10px] text-[#bfb0b9] whitespace-nowrap">
                  {formatDateTime(sess.last_message_at)}
                </p>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
