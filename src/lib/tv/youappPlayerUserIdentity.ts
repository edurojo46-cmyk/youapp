import { useMemo } from 'react';
import { useAtlasAuthStore } from '../../store/atlas/atlasAuthStore';

export interface YouAppPlayerUserIdentity {
  displayName: string;
  handle: string;
  avatarUrl: string;
  initial: string;
  isSignedIn: boolean;
}

function readStoredAvatar(): string {
  if (typeof window === 'undefined') return '';
  try {
    return String(window.localStorage.getItem('youapp_profile_avatar_v1') || '').trim();
  } catch {
    return '';
  }
}

/**
 * Estándar global para TODOS los reproductores de YOUAPP (Mi Señal, MiTV, YouMusic, YouReels):
 * muestra siempre la identidad del usuario YOUAPP (nombre, avatar y enlace a /perfil)
 * en el lugar donde antes se mostraba el canal externo de YouTube.
 */
export function useYouAppPlayerUser(fallbackSignalOwner?: string | null): YouAppPlayerUserIdentity {
  const user = useAtlasAuthStore((s) => s.user);

  return useMemo(() => {
    const isSignedIn = Boolean(user && !user.isAnonymous && (user.name || user.email));
    const rawName =
      (isSignedIn && (user?.name?.trim() || user?.email?.split('@')[0]?.trim())) ||
      String(fallbackSignalOwner || '').trim() ||
      'YOUAPP';
    const displayName = rawName.length > 28 ? `${rawName.slice(0, 27)}…` : rawName;
    const handleBase = rawName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_]+/g, '')
      .slice(0, 20);
    const handle = `@${handleBase || 'youapp'}`;
    const avatarUrl = readStoredAvatar() || (isSignedIn && user?.avatarUrl ? user.avatarUrl : '');
    const initial = (rawName.charAt(0) || 'Y').toUpperCase();

    return {
      displayName,
      handle,
      avatarUrl,
      initial,
      isSignedIn
    };
  }, [user, fallbackSignalOwner]);
}
