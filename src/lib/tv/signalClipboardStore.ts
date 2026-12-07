import { useSignalStore } from './signalStore';
import { loadPublicSignalById, persistSignal } from './signalPersistence';
import { buildCustomSignalFrom100, findSignal100ById } from './signals100Catalog';
import { buildCustomSignalFromCurated, findCuratedSignalById } from './curatedSignalsCatalog';
import type { CustomSignal, ScheduleBlock } from './signalTypes';

const CLIPBOARD_KEY = 'youapp_signal_clipboard_v1';
export const SIGNAL_CLIPBOARD_CHANGED_EVENT = 'youapp:signal-clipboard-changed';
let memoryClip: CopiedSignalClip | null = null;

export interface CopiedSignalClip {
  sourceId: string;
  sourceName: string;
  blocks: ScheduleBlock[];
  copiedAt: string;
}

function emitClipboardChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SIGNAL_CLIPBOARD_CHANGED_EVENT));
}

export function loadCopiedSignalClip(): CopiedSignalClip | null {
  if (memoryClip && Array.isArray(memoryClip.blocks) && memoryClip.blocks.length > 0) {
    return memoryClip;
  }
  if (typeof window === 'undefined') return null;
  for (const getter of [
    () => window.sessionStorage.getItem(CLIPBOARD_KEY),
    () => window.localStorage.getItem(CLIPBOARD_KEY)
  ]) {
    try {
      const raw = getter();
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.blocks) && parsed.blocks.length > 0) {
        memoryClip = parsed as CopiedSignalClip;
        return memoryClip;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export function clearCopiedSignalClip(): void {
  memoryClip = null;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(CLIPBOARD_KEY);
    } catch {
      // ignore
    }
    try {
      window.localStorage.removeItem(CLIPBOARD_KEY);
    } catch {
      // ignore
    }
  }
  emitClipboardChange();
}

async function resolveSignalSchedule(
  signalId: string,
  fallbackName?: string,
  directSignal?: CustomSignal | null
): Promise<CustomSignal | null> {
  if (directSignal && Array.isArray(directSignal.schedule) && directSignal.schedule.length > 0) {
    return directSignal;
  }
  const store = useSignalStore.getState();
  const cleanId = String(signalId || '').trim();
  const cleanNameLow = String(fallbackName || '').trim().toLowerCase();

  const fromSaved = store.getSavedSignal(cleanId);
  if (fromSaved && Array.isArray(fromSaved.schedule) && fromSaved.schedule.length > 0) {
    return fromSaved;
  }

  // Buscar por id, clientSignalId o nombre en savedSignalsById y recentUnsavedSignals
  const localCandidates: CustomSignal[] = [
    ...(store.activeSignal ? [store.activeSignal] : []),
    ...Object.values(store.savedSignalsById || {}),
    ...(store.recentUnsavedSignals || [])
  ];
  for (const cand of localCandidates) {
    if (!cand || !Array.isArray(cand.schedule) || cand.schedule.length === 0) continue;
    const cid = String(cand.id || '').trim();
    const clientId = String((cand as any).clientSignalId || '').trim();
    if (cleanId && (cid === cleanId || clientId === cleanId)) return cand;
  }
  if (cleanNameLow) {
    for (const cand of localCandidates) {
      if (!cand || !Array.isArray(cand.schedule) || cand.schedule.length === 0) continue;
      if (String(cand.name || '').trim().toLowerCase() === cleanNameLow) return cand;
    }
  }

  const s100 = findSignal100ById(cleanId) || (fallbackName ? findSignal100ById(fallbackName) : null);
  if (s100) {
    return buildCustomSignalFrom100(s100);
  }
  const curated =
    findCuratedSignalById(cleanId) || (fallbackName ? findCuratedSignalById(fallbackName) : null);
  if (curated) {
    return buildCustomSignalFromCurated(curated);
  }
  try {
    const pub = await loadPublicSignalById(cleanId);
    if (pub && Array.isArray(pub.schedule) && pub.schedule.length > 0) {
      return pub;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function copySignalToClipboard(
  signalId: string,
  fallbackName?: string,
  directSignal?: CustomSignal | null
): Promise<{ ok: true; clip: CopiedSignalClip } | { ok: false; error: string }> {
  const resolved = await resolveSignalSchedule(signalId, fallbackName, directSignal);
  if (!resolved || !resolved.schedule.length) {
    return { ok: false, error: 'No encontramos videos en esta señal para copiar.' };
  }
  const slimBlocks: ScheduleBlock[] = resolved.schedule.slice(0, 60).map((b) => {
    const ci = b?.contentItem as any;
    return {
      ...b,
      contentItem: ci
        ? {
            id: ci.id,
            providerId: ci.providerId,
            type: ci.type || 'video',
            provider: ci.provider || 'youtube',
            title: ci.title || '',
            thumbnailUrl: ci.thumbnailUrl || ci.thumbnail || '',
            thumbnail: ci.thumbnail || ci.thumbnailUrl || '',
            videoUrl: ci.videoUrl || ci.sourceUrl || '',
            sourceUrl: ci.sourceUrl || ci.videoUrl || '',
            channelName: ci.channelName || ci.channelTitle || '',
            channelTitle: ci.channelTitle || ci.channelName || '',
            channelId: ci.channelId || ''
          }
        : b.contentItem
    } as ScheduleBlock;
  });

  const clip: CopiedSignalClip = {
    sourceId: resolved.id || signalId,
    sourceName: resolved.name || fallbackName || 'Mi Señal',
    blocks: slimBlocks,
    copiedAt: new Date().toISOString()
  };
  memoryClip = clip;
  const serialized = JSON.stringify(clip);
  try {
    window.sessionStorage.setItem(CLIPBOARD_KEY, serialized);
  } catch {
    // ignore
  }
  try {
    window.localStorage.setItem(CLIPBOARD_KEY, serialized);
  } catch {
    // Fallback ya persistido en memoryClip + sessionStorage
  }
  emitClipboardChange();
  return { ok: true, clip };
}

export async function pasteClipboardIntoSignal(
  targetSignalId: string,
  targetFallbackName?: string,
  directTargetSignal?: CustomSignal | null
): Promise<
  | { ok: true; addedCount: number; targetName: string; signal: CustomSignal }
  | { ok: false; error: string }
> {
  const clip = loadCopiedSignalClip();
  if (!clip || clip.blocks.length === 0) {
    return { ok: false, error: 'Primero copiá una señal.' };
  }
  const target = await resolveSignalSchedule(targetSignalId, targetFallbackName, directTargetSignal);
  const nowIso = new Date().toISOString();
  const baseSchedule = target?.schedule || [];
  const existingKeys = new Set(
    baseSchedule.map((b) => String(b?.contentItem?.providerId || b?.contentItem?.id || b?.id || ''))
  );

  let offsetSec = baseSchedule.reduce((acc, b) => acc + Math.max(1, Number(b?.durationSec) || 480), 0);
  const freshBlocks: ScheduleBlock[] = [];
  for (let i = 0; i < clip.blocks.length; i++) {
    const src = clip.blocks[i];
    const key = String(src?.contentItem?.providerId || src?.contentItem?.id || src?.id || '');
    if (!key || existingKeys.has(key)) continue;
    existingKeys.add(key);
    const dur = Math.max(1, Number(src.durationSec) || 480);
    freshBlocks.push({
      ...src,
      id: `paste-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      position: baseSchedule.length + freshBlocks.length,
      startOffsetSec: offsetSec,
      durationSec: dur
    });
    offsetSec += dur;
  }

  if (freshBlocks.length === 0) {
    return {
      ok: true,
      addedCount: 0,
      targetName: target?.name || targetFallbackName || 'tu señal',
      signal: target as CustomSignal
    };
  }

  const updated: CustomSignal = {
    ...(target || {
      id: targetSignalId,
      name: targetFallbackName || 'Mi Señal',
      prompt: `Combinada con ${clip.sourceName}`,
      visibility: 'public',
      created_at: nowIso
    }),
    schedule: [...baseSchedule, ...freshBlocks],
    updated_at: nowIso
  };

  const store = useSignalStore.getState();
  if (store.activeSignal?.id === updated.id) {
    store.setSignal(updated, { saveToOwn: true, preservePlayback: true });
  } else {
    store.saveSignalToOwn(updated);
  }
  void persistSignal(updated);

  return {
    ok: true,
    addedCount: freshBlocks.length,
    targetName: updated.name,
    signal: updated
  };
}

export function pasteClipboardAsNewSignal():
  | { ok: true; signal: CustomSignal }
  | { ok: false; error: string } {
  const clip = loadCopiedSignalClip();
  if (!clip || clip.blocks.length === 0) {
    return { ok: false, error: 'Primero copiá una señal.' };
  }
  const nowIso = new Date().toISOString();
  const newId = `sig-copy-${Date.now().toString(36)}`;
  let offsetSec = 0;
  const blocks: ScheduleBlock[] = clip.blocks.map((b, i) => {
    const dur = Math.max(1, Number(b.durationSec) || 480);
    const item: ScheduleBlock = {
      ...b,
      id: `${newId}-b${i}`,
      position: i,
      startOffsetSec: offsetSec,
      durationSec: dur
    };
    offsetSec += dur;
    return item;
  });

  const newSignal: CustomSignal = {
    id: newId,
    name: `Copia de ${clip.sourceName}`.slice(0, 64),
    prompt: `Basada en ${clip.sourceName}`,
    mainTopic: clip.sourceName,
    visibility: 'public',
    created_at: nowIso,
    updated_at: nowIso,
    schedule: blocks
  };

  useSignalStore.getState().saveSignalToOwn(newSignal);
  void persistSignal(newSignal);
  return { ok: true, signal: newSignal };
}
