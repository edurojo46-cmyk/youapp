import { useSignalStore } from './signalStore';
import { loadPublicSignalById, persistSignal } from './signalPersistence';
import { buildCustomSignalFrom100, findSignal100ById } from './signals100Catalog';
import { buildCustomSignalFromCurated, findCuratedSignalById } from './curatedSignalsCatalog';
import type { CustomSignal, ScheduleBlock } from './signalTypes';

const CLIPBOARD_KEY = 'youapp_signal_clipboard_v1';
export const SIGNAL_CLIPBOARD_CHANGED_EVENT = 'youapp:signal-clipboard-changed';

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
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CLIPBOARD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.blocks) || parsed.blocks.length === 0) return null;
    return parsed as CopiedSignalClip;
  } catch {
    return null;
  }
}

export function clearCopiedSignalClip(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(CLIPBOARD_KEY);
  } catch {
    // ignore
  }
  emitClipboardChange();
}

async function resolveSignalSchedule(
  signalId: string,
  fallbackName?: string
): Promise<CustomSignal | null> {
  const store = useSignalStore.getState();
  const fromSaved = store.getSavedSignal(signalId);
  if (fromSaved && Array.isArray(fromSaved.schedule) && fromSaved.schedule.length > 0) {
    return fromSaved;
  }
  if (
    store.activeSignal &&
    store.activeSignal.id === signalId &&
    Array.isArray(store.activeSignal.schedule) &&
    store.activeSignal.schedule.length > 0
  ) {
    return store.activeSignal;
  }
  const s100 = findSignal100ById(signalId) || (fallbackName ? findSignal100ById(fallbackName) : null);
  if (s100) {
    return buildCustomSignalFrom100(s100);
  }
  const curated =
    findCuratedSignalById(signalId) || (fallbackName ? findCuratedSignalById(fallbackName) : null);
  if (curated) {
    return buildCustomSignalFromCurated(curated);
  }
  try {
    const pub = await loadPublicSignalById(signalId);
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
  fallbackName?: string
): Promise<{ ok: true; clip: CopiedSignalClip } | { ok: false; error: string }> {
  const resolved = await resolveSignalSchedule(signalId, fallbackName);
  if (!resolved || !resolved.schedule.length) {
    return { ok: false, error: 'No encontramos videos en esta señal para copiar.' };
  }
  const clip: CopiedSignalClip = {
    sourceId: resolved.id || signalId,
    sourceName: resolved.name || fallbackName || 'Mi Señal',
    blocks: resolved.schedule.map((b) => ({ ...b })),
    copiedAt: new Date().toISOString()
  };
  try {
    localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(clip));
  } catch {
    return { ok: false, error: 'No se pudo guardar en el portapapeles local.' };
  }
  emitClipboardChange();
  return { ok: true, clip };
}

export async function pasteClipboardIntoSignal(
  targetSignalId: string,
  targetFallbackName?: string
): Promise<
  | { ok: true; addedCount: number; targetName: string; signal: CustomSignal }
  | { ok: false; error: string }
> {
  const clip = loadCopiedSignalClip();
  if (!clip || clip.blocks.length === 0) {
    return { ok: false, error: 'Primero copiá una señal.' };
  }
  const target = await resolveSignalSchedule(targetSignalId, targetFallbackName);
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
