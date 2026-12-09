import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Radio, Search, Tv, UserCheck, UserPlus, X } from 'lucide-react';
import { supabaseAnonKey, supabaseUrl } from '../../lib/supabase';

interface FoundUserRow {
  id: string;
  username: string;
  channelId?: string;
  channelSlug?: string | null;
  channelName?: string;
  signalId?: string;
  signalName?: string;
}

const FOLLOWED_USERS_KEY = 'youapp_followed_users_v1';

function readFollowedUserIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(FOLLOWED_USERS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

function toggleFollowedUserId(id: string): Set<string> {
  const next = readFollowedUserIds();
  if (next.has(id)) next.delete(id);
  else next.add(id);
  try {
    window.localStorage.setItem(FOLLOWED_USERS_KEY, JSON.stringify(Array.from(next)));
  } catch {
    // noop
  }
  return next;
}

export const UserSearchBox: React.FC = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoundUserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [followedIds, setFollowedIds] = useState<Set<string>>(() => readFollowedUserIds());
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const clean = query.trim().replace(/^@+/, '').replace(/[%*(),]/g, ' ').trim();
    if (clean.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (!supabaseUrl || !supabaseAnonKey) return;
      setLoading(true);
      try {
        const base = String(supabaseUrl).trim().replace(/\/+$/, '');
        const headers = {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json'
        };
        const enc = encodeURIComponent(clean);

        const [profRes, chanRes, sigRes] = await Promise.all([
          fetch(`${base}/rest/v1/profiles?select=id,username&username=ilike.*${enc}*&limit=12`, { headers }),
          fetch(
            `${base}/rest/v1/channels?select=id,user_id,name,slug&is_public=eq.true&or=(name.ilike.*${enc}*,slug.ilike.*${enc}*)&limit=8`,
            { headers }
          ),
          fetch(`${base}/rest/v1/custom_signals?select=id,client_signal_id,user_id,name&name=ilike.*${enc}*&limit=8`, {
            headers
          })
        ]);

        const profiles: any[] = profRes.ok ? await profRes.json() : [];
        const channels: any[] = chanRes.ok ? await chanRes.json() : [];
        const signals: any[] = sigRes.ok ? await sigRes.json() : [];

        const byUserId = new Map<string, FoundUserRow>();
        for (const p of Array.isArray(profiles) ? profiles : []) {
          const uid = String(p?.id || '').trim();
          const uname = String(p?.username || '').trim();
          if (!uid || !uname || /^tenant-/i.test(uname)) continue;
          byUserId.set(uid, { id: uid, username: uname });
        }

        // Enriquecer usuarios encontrados con sus canales/señales públicas
        const foundUids = Array.from(byUserId.keys());
        if (foundUids.length > 0) {
          const inClause = foundUids.join(',');
          const [uChRes, uSigRes] = await Promise.all([
            fetch(`${base}/rest/v1/channels?select=id,user_id,name,slug&is_public=eq.true&user_id=in.(${inClause})&limit=20`, {
              headers
            }).catch(() => null),
            fetch(`${base}/rest/v1/custom_signals?select=id,client_signal_id,user_id,name&user_id=in.(${inClause})&limit=20`, {
              headers
            }).catch(() => null)
          ]);
          const uChannels: any[] = uChRes && uChRes.ok ? await uChRes.json() : [];
          const uSignals: any[] = uSigRes && uSigRes.ok ? await uSigRes.json() : [];
          for (const ch of Array.isArray(uChannels) ? uChannels : []) {
            const entry = byUserId.get(String(ch?.user_id || ''));
            if (entry && !entry.channelId) {
              entry.channelId = String(ch.id);
              entry.channelSlug = ch.slug || null;
              entry.channelName = String(ch.name || '');
            }
          }
          for (const sig of Array.isArray(uSignals) ? uSignals : []) {
            const entry = byUserId.get(String(sig?.user_id || ''));
            if (entry && !entry.signalId) {
              entry.signalId = String(sig.client_signal_id || sig.id);
              entry.signalName = String(sig.name || '');
            }
          }
        }

        // Sumar también coincidencias directas por nombre de canal o señal
        for (const ch of Array.isArray(channels) ? channels : []) {
          const uid = String(ch?.user_id || ch?.id || '').trim();
          if (!uid) continue;
          const prev = byUserId.get(uid);
          if (prev) {
            if (!prev.channelId) {
              prev.channelId = String(ch.id);
              prev.channelSlug = ch.slug || null;
              prev.channelName = String(ch.name || '');
            }
          } else {
            byUserId.set(uid, {
              id: uid,
              username: String(ch.slug || ch.name || 'canal').trim(),
              channelId: String(ch.id),
              channelSlug: ch.slug || null,
              channelName: String(ch.name || '')
            });
          }
        }

        for (const sig of Array.isArray(signals) ? signals : []) {
          const uid = String(sig?.user_id || sig?.id || '').trim();
          if (!uid) continue;
          const prev = byUserId.get(uid);
          if (prev) {
            if (!prev.signalId) {
              prev.signalId = String(sig.client_signal_id || sig.id);
              prev.signalName = String(sig.name || '');
            }
          } else {
            byUserId.set(uid, {
              id: uid,
              username: String(sig.name || 'señal').trim(),
              signalId: String(sig.client_signal_id || sig.id),
              signalName: String(sig.name || '')
            });
          }
        }

        if (!cancelled) {
          setResults(Array.from(byUserId.values()).slice(0, 12));
          setOpen(true);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  return (
    <div
      ref={boxRef}
      style={{
        position: 'relative',
        width: '100%',
        marginBottom: '12px',
        zIndex: 40
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '9px',
          padding: '9px 14px',
          borderRadius: '999px',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          background: 'rgba(15, 23, 42, 0.54)',
          backdropFilter: 'blur(20px) saturate(160%)',
          WebkitBackdropFilter: 'blur(20px) saturate(160%)',
          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 8px 22px rgba(0, 0, 0, 0.22)'
        }}
      >
        <Search size={15} color="rgba(148, 163, 184, 0.9)" style={{ flexShrink: 0 }} />
        <input
          type="text"
          value={query}
          onFocus={() => {
            if (results.length > 0 || query.trim().length >= 2) setOpen(true);
          }}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar usuario o creador en YOUAPP (@nombre)…"
          aria-label="Buscar usuario en YOUAPP"
          style={{
            flex: 1,
            minWidth: 0,
            border: 'none',
            outline: 'none',
            background: 'transparent',
            color: '#f8fafc',
            fontSize: '13.5px',
            fontWeight: 480,
            letterSpacing: '-0.01em'
          }}
        />
        {query.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults([]);
              setOpen(false);
            }}
            aria-label="Limpiar búsqueda de usuario"
            style={{
              width: 22,
              height: 22,
              borderRadius: 999,
              border: 'none',
              background: 'rgba(255, 255, 255, 0.12)',
              color: '#e2e8f0',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={12} />
          </button>
        )}
      </div>

      {open && query.trim().length >= 2 && (
        <div
          role="listbox"
          aria-label="Resultados de usuarios"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            maxHeight: '320px',
            overflowY: 'auto',
            borderRadius: '18px',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            background: 'rgba(10, 15, 28, 0.94)',
            backdropFilter: 'blur(24px) saturate(175%)',
            WebkitBackdropFilter: 'blur(24px) saturate(175%)',
            boxShadow: '0 20px 48px rgba(0, 0, 0, 0.55)',
            padding: '6px'
          }}
        >
          {loading ? (
            <div style={{ padding: '12px', fontSize: '12.5px', color: '#94a3b8', textAlign: 'center' }}>
              Buscando usuarios en YOUAPP…
            </div>
          ) : results.length === 0 ? (
            <div style={{ padding: '12px', fontSize: '12.5px', color: '#94a3b8', textAlign: 'center' }}>
              No encontramos usuarios con «{query.trim()}».
            </div>
          ) : (
            results.map((u) => {
              const initials = u.username.slice(0, 2).toUpperCase();
              const isFollowed = followedIds.has(u.id);
              return (
                <div
                  key={u.id}
                  role="option"
                  aria-selected={false}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '8px 10px',
                    borderRadius: '12px',
                    borderBottom: '1px solid rgba(255, 255, 255, 0.06)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                    <span
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 999,
                        background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.35), rgba(99, 102, 241, 0.4))',
                        border: '1px solid rgba(255, 255, 255, 0.18)',
                        color: '#f8fafc',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      {initials}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '13px',
                          fontWeight: 650,
                          color: '#f8fafc',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        @{u.username}
                      </div>
                      {(u.channelName || u.signalName) && (
                        <div
                          style={{
                            fontSize: '11px',
                            color: '#94a3b8',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {u.channelName ? `TV: ${u.channelName}` : `Señal: ${u.signalName}`}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    {u.channelId && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate(`/c/${encodeURIComponent(u.channelSlug || u.channelId!)}`);
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '5px 10px',
                          borderRadius: '999px',
                          border: '1px solid rgba(56, 189, 248, 0.45)',
                          background: 'rgba(14, 165, 233, 0.2)',
                          color: '#e0f2fe',
                          fontSize: '11.5px',
                          fontWeight: 650,
                          cursor: 'pointer'
                        }}
                      >
                        <Tv size={12} />
                        <span>Canal</span>
                      </button>
                    )}
                    {!u.channelId && u.signalId && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate(`/misenal1?signal=${encodeURIComponent(u.signalId!)}&sharedSignal=1&autoplay=1`);
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '5px 10px',
                          borderRadius: '999px',
                          border: '1px solid rgba(56, 189, 248, 0.45)',
                          background: 'rgba(14, 165, 233, 0.2)',
                          color: '#e0f2fe',
                          fontSize: '11.5px',
                          fontWeight: 650,
                          cursor: 'pointer'
                        }}
                      >
                        <Radio size={12} />
                        <span>Señal</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFollowedIds(toggleFollowedUserId(u.id))}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '5px 10px',
                        borderRadius: '999px',
                        border: isFollowed
                          ? '1px solid rgba(52, 211, 153, 0.55)'
                          : '1px solid rgba(255, 255, 255, 0.18)',
                        background: isFollowed ? 'rgba(16, 185, 129, 0.22)' : 'rgba(255, 255, 255, 0.08)',
                        color: isFollowed ? '#a7f3d0' : '#f1f5f9',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {isFollowed ? <UserCheck size={12} /> : <UserPlus size={12} />}
                      <span>{isFollowed ? 'Siguiendo' : 'Seguir'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
