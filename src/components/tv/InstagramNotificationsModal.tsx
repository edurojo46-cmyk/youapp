import React, { useEffect, useMemo } from 'react';
import { Bell, Heart, MessageCircle, UserCheck, UserPlus, X } from 'lucide-react';
import type { CloudFollowRecord, CloudSocialInteraction } from '../../lib/tv/userFollowCloudStore';

export interface UnifiedInstagramNotification {
  id: string;
  kind: 'follow_in' | 'follow_out' | 'like' | 'comment';
  actorId: string;
  actorName: string;
  signalId?: string;
  signalName?: string;
  signalThumb?: string;
  signalRoute?: string;
  commentText?: string;
  createdAt: string;
  unread: boolean;
}

interface InstagramNotificationsModalProps {
  open: boolean;
  followers: CloudFollowRecord[];
  following: CloudFollowRecord[];
  interactions: CloudSocialInteraction[];
  lastSeenAtMs: number;
  myFollowedIds: Set<string>;
  busy?: boolean;
  onClose: () => void;
  onNavigateProfile: (userId: string, username: string) => void;
  onNavigateSignal: (route: string) => void;
  onToggleFollow: (targetId: string, targetName: string) => void;
}

function formatRelativeEs(iso: string): string {
  const ts = Date.parse(iso || '');
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'ahora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `hace ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `hace ${diffDay} d`;
  return new Date(ts).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
}

export const InstagramNotificationsModal: React.FC<InstagramNotificationsModalProps> = ({
  open,
  followers,
  following,
  interactions,
  lastSeenAtMs,
  myFollowedIds,
  busy,
  onClose,
  onNavigateProfile,
  onNavigateSignal,
  onToggleFollow
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const items = useMemo<UnifiedInstagramNotification[]>(() => {
    const out: UnifiedInstagramNotification[] = [];
    for (const f of followers) {
      const ts = Date.parse(f.createdAt || '') || 0;
      out.push({
        id: `fin-${f.id}`,
        kind: 'follow_in',
        actorId: f.followerId,
        actorName: f.followerName,
        createdAt: f.createdAt,
        unread: ts > lastSeenAtMs
      });
    }
    for (const it of interactions) {
      const ts = Date.parse(it.createdAt || '') || 0;
      out.push({
        id: `int-${it.id}`,
        kind: it.kind,
        actorId: it.actorId,
        actorName: it.actorName,
        signalId: it.signalId,
        signalName: it.signalName,
        signalThumb: it.signalThumb,
        signalRoute: it.signalRoute,
        commentText: it.commentText,
        createdAt: it.createdAt,
        unread: ts > lastSeenAtMs
      });
    }
    for (const f of following) {
      out.push({
        id: `fout-${f.id}`,
        kind: 'follow_out',
        actorId: f.targetId,
        actorName: f.targetName,
        createdAt: f.createdAt,
        unread: false
      });
    }
    return out.sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  }, [followers, following, interactions, lastSeenAtMs]);

  const unreadItems = items.filter((i) => i.unread);
  const olderItems = items.filter((i) => !i.unread);

  if (!open) return null;

  const renderRow = (item: UnifiedInstagramNotification) => {
    const initials = item.actorName.slice(0, 2).toUpperCase();
    const iFollow = myFollowedIds.has(item.actorId);
    const when = formatRelativeEs(item.createdAt);

    return (
      <div
        key={item.id}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '11px',
          padding: '10px 12px',
          borderRadius: '14px',
          background: item.unread ? 'rgba(56, 189, 248, 0.12)' : 'rgba(255, 255, 255, 0.03)',
          border: item.unread ? '1px solid rgba(56, 189, 248, 0.25)' : '1px solid rgba(255, 255, 255, 0.06)'
        }}
      >
        <button
          type="button"
          onClick={() => {
            onClose();
            onNavigateProfile(item.actorId, item.actorName);
          }}
          style={{
            position: 'relative',
            width: 42,
            height: 42,
            borderRadius: 999,
            border: '1px solid rgba(255, 255, 255, 0.2)',
            background:
              item.kind === 'like'
                ? 'linear-gradient(135deg, rgba(244, 63, 94, 0.42), rgba(236, 72, 153, 0.42))'
                : 'linear-gradient(135deg, rgba(56, 189, 248, 0.4), rgba(99, 102, 241, 0.45))',
            color: '#fff',
            fontSize: '13px',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0
          }}
        >
          {initials}
          <span
            style={{
              position: 'absolute',
              right: -2,
              bottom: -2,
              width: 18,
              height: 18,
              borderRadius: 999,
              background:
                item.kind === 'like'
                  ? '#ff3040'
                  : item.kind === 'comment'
                    ? '#38bdf8'
                    : '#2563eb',
              border: '2px solid #0f172a',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {item.kind === 'like' ? (
              <Heart size={9} fill="#fff" color="#fff" />
            ) : item.kind === 'comment' ? (
              <MessageCircle size={9} color="#fff" />
            ) : (
              <UserPlus size={9} color="#fff" />
            )}
          </span>
        </button>

        <div
          style={{ flex: 1, minWidth: 0, fontSize: '13px', lineHeight: 1.38, color: '#e2e8f0', cursor: 'pointer' }}
          onClick={() => {
            onClose();
            if ((item.kind === 'like' || item.kind === 'comment') && item.signalRoute) {
              onNavigateSignal(item.signalRoute);
            } else {
              onNavigateProfile(item.actorId, item.actorName);
            }
          }}
        >
          <strong style={{ color: '#ffffff' }}>@{item.actorName}</strong>{' '}
          {item.kind === 'follow_in' && 'empezó a seguirte.'}
          {item.kind === 'follow_out' && '— empezaste a seguirlo.'}
          {item.kind === 'like' && (
            <>
              le dio Me gusta a tu señal <strong style={{ color: '#f8fafc' }}>«{item.signalName || 'Mi Señal'}»</strong>.
            </>
          )}
          {item.kind === 'comment' && (
            <>
              comentó en <strong style={{ color: '#f8fafc' }}>«{item.signalName || 'Mi Señal'}»</strong>: «
              {item.commentText}»
            </>
          )}{' '}
          {when && <span style={{ color: '#94a3b8', fontSize: '11.5px' }}>{when}</span>}
        </div>

        {item.kind === 'follow_in' ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onToggleFollow(item.actorId, item.actorName)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '7px 12px',
              borderRadius: '10px',
              border: iFollow ? '1px solid rgba(255, 255, 255, 0.2)' : '1px solid rgba(56, 189, 248, 0.6)',
              background: iFollow ? 'rgba(255, 255, 255, 0.1)' : 'linear-gradient(135deg, #0ea5e9, #2563eb)',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 650,
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            {iFollow ? <UserCheck size={12} color="#4ade80" /> : <UserPlus size={12} />}
            <span>{iFollow ? 'Siguiendo' : 'Seguir'}</span>
          </button>
        ) : item.signalThumb ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              if (item.signalRoute) onNavigateSignal(item.signalRoute);
            }}
            style={{
              width: 44,
              height: 44,
              borderRadius: '10px',
              overflow: 'hidden',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              padding: 0,
              cursor: 'pointer',
              flexShrink: 0,
              background: '#1e293b'
            }}
          >
            <img
              src={item.signalThumb}
              alt={item.signalName || ''}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </button>
        ) : null}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Notificaciones"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1220,
        background: 'rgba(2, 6, 23, 0.72)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '460px',
          maxHeight: '82vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '24px',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          background: 'rgba(15, 23, 42, 0.96)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.6)',
          overflow: 'hidden',
          color: '#f8fafc'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '15px 18px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <Heart size={17} fill="#ff3040" color="#ff3040" />
            <strong style={{ fontSize: '15.5px', fontWeight: 700 }}>Notificaciones</strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar notificaciones"
            style={{
              width: 30,
              height: 30,
              borderRadius: 999,
              border: '1px solid rgba(255, 255, 255, 0.14)',
              background: 'rgba(255, 255, 255, 0.08)',
              color: '#e2e8f0',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={15} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px 18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {items.length === 0 ? (
            <div style={{ padding: '36px 16px', textAlign: 'center', color: '#94a3b8' }}>
              <Bell size={28} color="#38bdf8" style={{ marginBottom: '10px' }} />
              <div style={{ fontSize: '14px', fontWeight: 650, color: '#f8fafc', marginBottom: '4px' }}>
                Sin notificaciones todavía
              </div>
              <div style={{ fontSize: '12.5px' }}>
                Cuando alguien te siga, le dé Me gusta o comente tus señales, te va a aparecer acá al instante.
              </div>
            </div>
          ) : (
            <>
              {unreadItems.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#38bdf8', paddingLeft: '4px' }}>
                    Nuevas ({unreadItems.length})
                  </span>
                  {unreadItems.map(renderRow)}
                </div>
              )}
              {olderItems.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8', paddingLeft: '4px' }}>
                    Actividad reciente
                  </span>
                  {olderItems.map(renderRow)}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
