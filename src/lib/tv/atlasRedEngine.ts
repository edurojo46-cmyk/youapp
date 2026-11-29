// ============================================================================
// ATLAS RED V1 — Motor de Nodos Dirigidos (Repetidor / Yo repito · Repetidora / Me repiten)
// - 1 relación dirigida A -> B (A repite a B) leída desde ambas perspectivas.
// - 4 reglas ATLAS Red: sin duplicados, sin bucles A->A/A->B->A, miniatura dinámica
//   y afinidad temática respetando conexiones activas y pruebas de 7 días. US$ 0.
// ============================================================================

import { findSignal100ById, suggestRelatedSignals100, type Signal100Definition } from './signals100Catalog';
import { loadSocialGraph } from './youappSocialStore';
import { readRedVivaState } from './atlasRedVivaStore';
import type { SignalMembershipItem } from './associationsService';

export type NetworkNodeRole = 'repetidor' | 'repetidora';

export interface NetworkShareNode {
  id: string;
  name: string;
  role: NetworkNodeRole;
  roleLabel: string;
  directionHint: string;
  thumbnailUrl: string;
  route: string;
  isLiveConnection: boolean;
}

export interface AtlasRedSelection {
  repetidor: NetworkShareNode | null;
  repetidora: NetworkShareNode | null;
}

function pickDynamicThumb(sig: Signal100Definition, salt: number): string {
  const vids = sig.videos || [];
  if (vids.length === 0) {
    return `https://i.ytimg.com/vi/${sig.coverVideoId}/hqdefault.jpg`;
  }
  const idx = Math.abs(salt) % Math.min(vids.length, 4);
  const chosenId = vids[idx]?.id || sig.coverVideoId;
  return `https://i.ytimg.com/vi/${chosenId}/hqdefault.jpg`;
}

function buildSignalRoute(targetId: string, fromSignalId: string): string {
  return `/misenal1?signal=${encodeURIComponent(targetId)}&src=repetidora&from_signal=${encodeURIComponent(
    fromSignalId
  )}`;
}

/**
 * Selecciona 1 Repetidor (Yo repito) + 1 Repetidora (Me repiten) para viajar
 * dentro de la tarjeta compartida YOUAPPTV aplicando las 4 reglas de Atlas Red.
 */
export function selectAtlasRedNodesForShare(params: {
  signalId: string;
  signalName: string;
  blockTitles?: string[];
  memberships?: SignalMembershipItem[];
}): AtlasRedSelection {
  const { signalId, signalName, blockTitles = [], memberships = [] } = params;
  const selfId = String(signalId || '').trim().toLowerCase();
  const usedIds = new Set<string>(selfId ? [selfId] : []);
  const daySalt = Math.floor(Date.now() / (1000 * 60 * 60 * 6)); // rota cada 6 h

  const social = loadSocialGraph();
  const redViva = readRedVivaState();

  let repetidor: NetworkShareNode | null = null;
  let repetidora: NetworkShareNode | null = null;

  // 1) REPETIDOR ("Yo repito"): priorizar señales reales a las que el dueño se unió o asoció
  const followedMeta = (social.followedSignalsMeta || []).filter(
    (m) => m.id && !usedIds.has(m.id.toLowerCase()) && m.thumbnailUrl
  );
  if (followedMeta.length > 0) {
    const pick = followedMeta[daySalt % followedMeta.length];
    usedIds.add(pick.id.toLowerCase());
    repetidor = {
      id: pick.id,
      name: pick.name,
      role: 'repetidor',
      roleLabel: 'Mi Repetidor',
      directionHint: 'Yo repito',
      thumbnailUrl: pick.thumbnailUrl!,
      route: buildSignalRoute(pick.id, signalId),
      isLiveConnection: true
    };
  }

  // 2) REPETIDORA ("Me repiten"): priorizar pruebas activas de 7 días o repetidoras recíprocas
  if (
    redViva.activeTrial &&
    redViva.activeTrial.status === 'ACTIVE_7D' &&
    !usedIds.has(redViva.activeTrial.guestChannelId.toLowerCase())
  ) {
    const trial = redViva.activeTrial;
    const cleanId = trial.guestChannelId.replace(/^curator-/, '');
    const match100 = findSignal100ById(cleanId) || findSignal100ById(trial.guestChannelName);
    if (match100 && !usedIds.has(match100.id.toLowerCase())) {
      usedIds.add(match100.id.toLowerCase());
      repetidora = {
        id: match100.id,
        name: trial.guestChannelName || match100.title,
        role: 'repetidora',
        roleLabel: 'Mi Repetidora',
        directionHint: 'Me repite · 7d',
        thumbnailUrl: pickDynamicThumb(match100, daySalt + 1),
        route: buildSignalRoute(match100.id, signalId),
        isLiveConnection: true
      };
    }
  }

  if (!repetidora && memberships.length > 0) {
    const incoming = memberships.filter(
      (m) =>
        (m.membershipRole === 'repeater' || m.membershipRole === 'reciprocal_repeater') &&
        m.channelId &&
        !usedIds.has(m.channelId.toLowerCase())
    );
    for (const m of incoming) {
      const match100 = findSignal100ById(m.channelId) || findSignal100ById(m.channelName);
      const ytMatch = (m.featuredVideoUrl || m.originUrl || '').match(
        /(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/
      );
      const thumb =
        match100
          ? pickDynamicThumb(match100, daySalt + 2)
          : ytMatch?.[1]
          ? `https://i.ytimg.com/vi/${ytMatch[1]}/hqdefault.jpg`
          : '';
      if (thumb) {
        const nodeId = match100?.id || m.channelId;
        usedIds.add(nodeId.toLowerCase());
        repetidora = {
          id: nodeId,
          name: m.channelName || match100?.title || 'Repetidora aliada',
          role: 'repetidora',
          roleLabel: 'Mi Repetidora',
          directionHint: 'Me repite',
          thumbnailUrl: thumb,
          route: buildSignalRoute(nodeId, signalId),
          isLiveConnection: true
        };
        break;
      }
    }
  }

  // 3) Completar nodos faltantes con afinidad temática (arranque en frío, respetando sin duplicados ni bucles)
  const suggested = suggestRelatedSignals100(signalName, signalId, blockTitles, 6).filter(
    (s) => !usedIds.has(s.id.toLowerCase())
  );

  if (!repetidor && suggested.length > 0) {
    const pick = suggested.shift()!;
    usedIds.add(pick.id.toLowerCase());
    repetidor = {
      id: pick.id,
      name: pick.title,
      role: 'repetidor',
      roleLabel: 'Mi Repetidor',
      directionHint: 'Yo repito',
      thumbnailUrl: pickDynamicThumb(pick, daySalt),
      route: buildSignalRoute(pick.id, signalId),
      isLiveConnection: false
    };
  }

  if (!repetidora && suggested.length > 0) {
    const pick = suggested.shift()!;
    usedIds.add(pick.id.toLowerCase());
    repetidora = {
      id: pick.id,
      name: pick.title,
      role: 'repetidora',
      roleLabel: 'Mi Repetidora',
      directionHint: 'Me repite',
      thumbnailUrl: pickDynamicThumb(pick, daySalt + 1),
      route: buildSignalRoute(pick.id, signalId),
      isLiveConnection: false
    };
  }

  return { repetidor, repetidora };
}

/**
 * Resuelve un nodo compartido (?rep_out=... / ?rep_in=...) para mostrarlo
 * como puerta de descubrimiento al abrir una señal compartida.
 */
export function resolveNetworkNodeById(
  rawId: string | null | undefined,
  role: NetworkNodeRole,
  fromSignalId: string
): NetworkShareNode | null {
  const id = String(rawId || '').trim();
  if (!id || id.toLowerCase() === String(fromSignalId || '').trim().toLowerCase()) {
    return null;
  }
  const match100 = findSignal100ById(id);
  if (match100) {
    return {
      id: match100.id,
      name: match100.title,
      role,
      roleLabel: role === 'repetidor' ? 'Repetidor' : 'Repetidora',
      directionHint: role === 'repetidor' ? 'Señal que repite' : 'Señal que la repite',
      thumbnailUrl: `https://i.ytimg.com/vi/${match100.coverVideoId}/hqdefault.jpg`,
      route: buildSignalRoute(match100.id, fromSignalId),
      isLiveConnection: true
    };
  }
  const social = loadSocialGraph();
  const meta = (social.followedSignalsMeta || []).find((m) => m.id === id);
  if (meta) {
    return {
      id: meta.id,
      name: meta.name,
      role,
      roleLabel: role === 'repetidor' ? 'Repetidor' : 'Repetidora',
      directionHint: role === 'repetidor' ? 'Señal que repite' : 'Señal que la repite',
      thumbnailUrl: meta.thumbnailUrl || '',
      route: buildSignalRoute(meta.id, fromSignalId),
      isLiveConnection: true
    };
  }
  return null;
}
