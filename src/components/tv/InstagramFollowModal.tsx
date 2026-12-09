import React, { useEffect, useMemo, useState } from 'react';
import { Search, UserCheck, UserPlus, X } from 'lucide-react';
import type { CloudFollowRecord } from '../../lib/tv/userFollowCloudStore';

interface InstagramFollowModalProps {
  open: boolean;
  initialTab: 'followers' | 'following';
  profileDisplayName: string;
  followers: CloudFollowRecord[];
  following: CloudFollowRecord[];
  currentUserId?: string;
  myFollowedIds: Set<string>;
  myFollowerIds: Set<string>;
  busy?: boolean;
  onClose: () => void;
  onNavigateProfile: (userId: string, username: string) => void;
  onToggleFollow: (targetId: string, targetName: string) => void;
}

export const InstagramFollowModal: React.FC<InstagramFollowModalProps> = ({
  open,
  initialTab,
  profileDisplayName,
  followers,
  following,
  currentUserId,
  myFollowedIds,
  myFollowerIds,
  busy,
  onClose,
  onNavigateProfile,
  onToggleFollow
}) => {
  const [tab, setTab] = useState<'followers' | 'following'>(initialTab);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setSearch('');
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const rows = useMemo(() => {
    const list =
      tab === 'followers'
        ? followers.map((f) => ({
            id: f.followerId,
            username: f.followerName,
            createdAt: f.createdAt
          }))
        : following.map((f) => ({
            id: f.targetId,
            username: f.targetName,
            createdAt: f.createdAt
          }));
    const q = search.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return list;
    return list.filter((u) => u.username.toLowerCase().includes(q));
  }, [tab, followers, following, search]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Seguidores y seguidos de ${profileDisplayName}`}
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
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
          maxWidth: '420px',
          maxHeight: '80vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '24px',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          background: 'rgba(15, 23, 42, 0.94)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55)',
          overflow: 'hidden',
          color: '#f8fafc'
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px 10px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
          }}
        >
          <strong style={{ fontSize: '15px', fontWeight: 700, letterSpacing: '-0.01em' }}>
            @{profileDisplayName}
          </strong>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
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

        {/* Instagram-style Tabs: Seguidores | Seguidos */}
        <div
          role="tablist"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'followers'}
            onClick={() => setTab('followers')}
            style={{
              padding: '12px 10px',
              border: 'none',
              borderBottom: tab === 'followers' ? '2px solid #38bdf8' : '2px solid transparent',
              background: 'transparent',
              color: tab === 'followers' ? '#ffffff' : '#94a3b8',
              fontSize: '13.5px',
              fontWeight: tab === 'followers' ? 700 : 500,
              cursor: 'pointer'
            }}
          >
            {followers.length} {followers.length === 1 ? 'Seguidor' : 'Seguidores'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'following'}
            onClick={() => setTab('following')}
            style={{
              padding: '12px 10px',
              border: 'none',
              borderBottom: tab === 'following' ? '2px solid #38bdf8' : '2px solid transparent',
              background: 'transparent',
              color: tab === 'following' ? '#ffffff' : '#94a3b8',
              fontSize: '13.5px',
              fontWeight: tab === 'following' ? 700 : 500,
              cursor: 'pointer'
            }}
          >
            {following.length} {following.length === 1 ? 'Seguido' : 'Seguidos'}
          </button>
        </div>

        {/* Search input */}
        <div style={{ padding: '10px 14px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 12px',
              borderRadius: '12px',
              background: 'rgba(255, 255, 255, 0.07)',
              border: '1px solid rgba(255, 255, 255, 0.1)'
            }}
          >
            <Search size={14} color="#94a3b8" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar…"
              style={{
                flex: 1,
                border: 'none',
                outline: 'none',
                background: 'transparent',
                color: '#f8fafc',
                fontSize: '13.5px'
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  padding: 0
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* User list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '4px 12px 16px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {rows.length === 0 ? (
            <div style={{ padding: '28px 14px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
              {search.trim()
                ? `Sin resultados para "${search.trim()}"`
                : tab === 'followers'
                  ? 'Todavía no tiene seguidores.'
                  : 'Todavía no sigue a ningún usuario.'}
            </div>
          ) : (
            rows.map((u) => {
              const isMe = Boolean(currentUserId && u.id === currentUserId);
              const iFollow = myFollowedIds.has(u.id);
              const followsMe = myFollowerIds.has(u.id);
              const initials = u.username.slice(0, 2).toUpperCase();
              return (
                <div
                  key={`${tab}-${u.id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '8px 6px',
                    borderRadius: '14px'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateProfile(u.id, u.username);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '11px',
                      flex: 1,
                      minWidth: 0,
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      textAlign: 'left',
                      cursor: 'pointer',
                      color: '#f8fafc'
                    }}
                  >
                    <span
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 999,
                        background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.4), rgba(99, 102, 241, 0.45))',
                        border: '1px solid rgba(255, 255, 255, 0.2)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '13px',
                        fontWeight: 700,
                        flexShrink: 0
                      }}
                    >
                      {initials}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '14px', fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        @{u.username}
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                        {isMe ? 'Tu cuenta' : followsMe && iFollow ? 'Se siguen mutuamente' : followsMe ? 'Te sigue' : 'Creador YOUAPP'}
                      </div>
                    </div>
                  </button>

                  {!isMe && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onToggleFollow(u.id, u.username)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '7px 13px',
                        borderRadius: '10px',
                        border: iFollow
                          ? '1px solid rgba(255, 255, 255, 0.2)'
                          : '1px solid rgba(56, 189, 248, 0.6)',
                        background: iFollow
                          ? 'rgba(255, 255, 255, 0.1)'
                          : 'linear-gradient(135deg, #0ea5e9, #2563eb)',
                        color: '#ffffff',
                        fontSize: '12.5px',
                        fontWeight: 650,
                        cursor: 'pointer',
                        flexShrink: 0
                      }}
                    >
                      {iFollow ? <UserCheck size={13} color="#4ade80" /> : <UserPlus size={13} />}
                      <span>{iFollow ? 'Siguiendo' : followsMe ? 'Seguir también' : 'Seguir'}</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
