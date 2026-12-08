import React, { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { flushSavedContentOfflineOutbox } from '../../store/youapp/youappStreamingStore';

export const NETWORK_RESTORED_EVENT = 'youapp:network-restored';

export const OfflineStatusBanner: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justRestored, setJustRestored] = useState(false);

  useEffect(() => {
    let restoreTimer: number | null = null;

    const handleOffline = () => {
      setIsOnline(false);
      setJustRestored(false);
    };

    const handleOnline = () => {
      setIsOnline(true);
      setJustRestored(true);
      // 1. Subir automáticamente cualquier guardado realizado sin señal
      void flushSavedContentOfflineOutbox();
      // 2. Avisar a los reproductores para que retomen limpio sin saltar de video
      window.dispatchEvent(new Event(NETWORK_RESTORED_EVENT));
      if (restoreTimer) window.clearTimeout(restoreTimer);
      restoreTimer = window.setTimeout(() => setJustRestored(false), 3200);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    // Al montar online, verificar si quedó algo en la cola offline de una sesión previa
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void flushSavedContentOfflineOutbox();
    }

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (restoreTimer) window.clearTimeout(restoreTimer);
    };
  }, []);

  if (isOnline && !justRestored) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: 12,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '7px 14px',
        borderRadius: 999,
        background: isOnline ? 'rgba(6, 78, 59, 0.92)' : 'rgba(15, 23, 42, 0.92)',
        border: isOnline
          ? '1px solid rgba(52, 211, 153, 0.55)'
          : '1px solid rgba(251, 191, 36, 0.45)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        color: '#f8fafc',
        fontSize: 12,
        fontWeight: 650,
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.38)',
        pointerEvents: 'none',
        maxWidth: '92vw',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis'
      }}
    >
      {isOnline ? (
        <>
          <Wifi size={14} color="#34d399" />
          <span>Conexión recuperada · Sincronizando tu cuenta…</span>
        </>
      ) : (
        <>
          <WifiOff size={14} color="#fbbf24" />
          <span>Sin conexión · Modo Offline (listas y audios guardados disponibles)</span>
        </>
      )}
    </div>
  );
};
