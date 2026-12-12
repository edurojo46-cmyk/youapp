import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { CustomSignal, ScheduleBlock } from './signalTypes';
import { persistSignal, persistScheduleMutation, logSignalEvent } from './signalPersistence';
import { recordTodayServedTracks } from './dailyServedMusicTracker';

export interface SignalState {
  activeSignal: CustomSignal | null;
  savedSignalsById: Record<string, CustomSignal>;
  recentUnsavedSignals: CustomSignal[];
  currentBlockId: string | null;
  currentBlockIndex: number;
  persistStatus: 'local' | 'saving' | 'saved' | 'failed';

  // Actions
  setSignal: (
    signal: CustomSignal,
    options?: { saveToOwn?: boolean; preservePlayback?: boolean }
  ) => void;
  saveSignalToOwn: (signal: CustomSignal) => void;
  removeSavedSignal: (signalId: string) => void;
  removeRecentSignal: (signalId: string) => void;
  mergeCloudSignals: (signals: CustomSignal[], options?: { preserveActive?: boolean }) => void;
  renameSignal: (newName: string) => void;
  getSavedSignal: (signalId: string) => CustomSignal | null;
  setPersistStatus: (status: 'local' | 'saving' | 'saved' | 'failed') => void;
  next: () => void;
  previous: () => void;
  reorder: (fromIndex: number, toIndex: number) => void;
  moveChannelGroup: (channelKey: string, direction: 'up' | 'down') => void;
  removeChannelGroup: (channelKey: string) => void;
  remove: (blockId: string) => void;
  replace: (blockId: string, newBlock: ScheduleBlock) => void;
  insert: (block: ScheduleBlock, afterPosition: number) => void;
  jumpTo: (blockId: string) => void;
}

function recalculateOffsets(schedule: ScheduleBlock[]): ScheduleBlock[] {
  let currentSec = 0;
  const seenIds = new Set<string>();
  const validSchedule: ScheduleBlock[] = [];
  
  for (let i = 0; i < schedule.length; i++) {
    const block = schedule[i];
    
    // Invariant 3: contentKey sin duplicados
    const contentKey = block.contentItem.id || block.id;
    if (seenIds.has(contentKey)) continue; // skip duplicate content
    seenIds.add(contentKey);
    
    // Invariant 1 & 2: positions = 0..N-1 and startOffsetSec siempre creciente
    const updated = { 
      ...block, 
      position: validSchedule.length, 
      startOffsetSec: currentSec 
    };
    currentSec += Math.max(1, block.durationSec || 1); // Ensure always strictly growing
    validSchedule.push(updated);
  }
  
  return validSchedule;
}

const syncSavedIfAlreadySaved = (
  saved: Record<string, CustomSignal> | undefined,
  updated: CustomSignal
): Record<string, CustomSignal> => {
  const map = saved || {};
  if (!map[updated.id]) return map;
  return { ...map, [updated.id]: updated };
};

export const useSignalStore = create<SignalState>()(
  persist(
    (set, get) => ({
      activeSignal: null,
      savedSignalsById: {},
      recentUnsavedSignals: [],
      currentBlockId: null,
      currentBlockIndex: 0,
      persistStatus: 'local',

      setPersistStatus: (status) => set({ persistStatus: status }),

      getSavedSignal: (signalId) => {
        if (!signalId) return null;
        const map = get().savedSignalsById || {};
        if (map[signalId]) return map[signalId];
        const fromSaved =
          Object.values(map).find(
            (s) => s?.id === signalId || (s as any)?.clientSignalId === signalId
          ) || null;
        if (fromSaved) return fromSaved;
        const recents = Array.isArray(get().recentUnsavedSignals) ? get().recentUnsavedSignals : [];
        return (
          recents.find(
            (s) => s?.id === signalId || (s as any)?.clientSignalId === signalId
          ) || null
        );
      },

      setSignal: (signal, options) => {
        const shouldSave = options?.saveToOwn !== false;
        // Ley Universal de No-Repetición (3 días): registrar automáticamente TODOS los bloques de cada onda activada
        if (Array.isArray(signal?.schedule) && signal.schedule.length > 0) {
          const toRecord = signal.schedule
            .map((b) => ({
              videoId: String(b?.contentItem?.providerId || b?.contentItem?.id || '').trim(),
              title: String(b?.contentItem?.title || '').trim(),
              channelTitle: String(b?.contentItem?.channelTitle || '').trim()
            }))
            .filter((x) => x.videoId);
          if (toRecord.length > 0) {
            recordTodayServedTracks(toRecord);
          }
        }
        set((state) => {
          const isSameSignal = Boolean(
            state.activeSignal && state.activeSignal.id === signal.id
          );
          const shouldPreserve =
            options?.preservePlayback === false
              ? false
              : Boolean(options?.preservePlayback || isSameSignal);
          let nextBlockId: string | null = signal.schedule[0]?.id || null;
          let nextBlockIndex = 0;

          if (shouldPreserve && state.currentBlockId) {
            const matchedIdx = signal.schedule.findIndex((b) => b.id === state.currentBlockId);
            if (matchedIdx >= 0) {
              nextBlockId = signal.schedule[matchedIdx].id;
              nextBlockIndex = matchedIdx;
            } else {
              const prevBlock = state.activeSignal?.schedule?.[state.currentBlockIndex];
              const prevContentId = prevBlock?.contentItem?.providerId || prevBlock?.contentItem?.id;
              if (prevContentId) {
                const byContentIdx = signal.schedule.findIndex(
                  (b) => (b.contentItem?.providerId || b.contentItem?.id) === prevContentId
                );
                if (byContentIdx >= 0) {
                  nextBlockId = signal.schedule[byContentIdx].id;
                  nextBlockIndex = byContentIdx;
                }
              }
            }
          }

          const nextSaved = shouldSave
            ? {
                ...(state.savedSignalsById || {}),
                [signal.id]: signal
              }
            : state.savedSignalsById || {};

          const isAlreadySaved = Boolean(nextSaved[signal.id]);
          const isEphemeralSharedLink = Boolean((signal as any)?.__isSharedLink);
          const prevRecents = Array.isArray(state.recentUnsavedSignals)
            ? state.recentUnsavedSignals
            : [];
          const nextRecents =
            !shouldSave && !isAlreadySaved && !isEphemeralSharedLink && signal.schedule?.length > 0
              ? [signal, ...prevRecents.filter((r) => r.id !== signal.id)].slice(0, 8)
              : isAlreadySaved
                ? prevRecents.filter((r) => r.id !== signal.id)
                : prevRecents;

          return {
            activeSignal: signal,
            savedSignalsById: nextSaved,
            recentUnsavedSignals: nextRecents,
            currentBlockId: nextBlockId,
            currentBlockIndex: nextBlockIndex
          };
        });
      },

      saveSignalToOwn: (signal) => {
        if (!signal?.id) return;
        set((state) => ({
          savedSignalsById: {
            ...(state.savedSignalsById || {}),
            [signal.id]: signal
          },
          recentUnsavedSignals: (state.recentUnsavedSignals || []).filter((r) => r.id !== signal.id)
        }));
      },

      removeSavedSignal: (signalId) => {
        if (!signalId) return;
        set((state) => {
          const nextSaved = { ...(state.savedSignalsById || {}) };
          delete nextSaved[signalId];
          return { savedSignalsById: nextSaved };
        });
      },

      removeRecentSignal: (signalId) => {
        if (!signalId) return;
        set((state) => ({
          recentUnsavedSignals: (state.recentUnsavedSignals || []).filter((r) => r.id !== signalId)
        }));
      },

      mergeCloudSignals: (signals: CustomSignal[], options?: { preserveActive?: boolean }) => {
        if (!signals?.length) return;
        set((state) => {
          const nextSaved = { ...(state.savedSignalsById || {}) };
          for (const cloudSig of signals) {
            const localSig = nextSaved[cloudSig.id];
            const cloudTs = Date.parse(cloudSig.updated_at || '') || 0;
            const localTs = Date.parse(localSig?.updated_at || '') || 0;
            if (!localSig || cloudTs > localTs) {
              nextSaved[cloudSig.id] = cloudSig;
            }
          }
          const activeId = state.activeSignal?.id;
          const isEphemeralShared = Boolean(
            options?.preserveActive || (state.activeSignal as any)?.__isSharedLink
          );
          const updatedActive =
            !isEphemeralShared &&
            activeId &&
            nextSaved[activeId] &&
            nextSaved[activeId] !== state.activeSignal
              ? nextSaved[activeId]
              : state.activeSignal;
          return {
            savedSignalsById: nextSaved,
            activeSignal: updatedActive,
            persistStatus: 'saved'
          };
        });
      },

      renameSignal: (newName: string) => {
        const cleaned = newName.trim();
        if (!cleaned) return;
        const { activeSignal } = get();
        if (!activeSignal) return;
        const updatedSignal: CustomSignal = {
          ...activeSignal,
          name: cleaned,
          updated_at: new Date().toISOString()
        };
        set((state) => ({
          activeSignal: updatedSignal,
          savedSignalsById: {
            ...(state.savedSignalsById || {}),
            [updatedSignal.id]: updatedSignal
          },
          persistStatus: 'saving'
        }));
        persistSignal(updatedSignal)
          .then((ok) => set({ persistStatus: ok ? 'saved' : 'local' }))
          .catch(() => set({ persistStatus: 'local' }));
      },

      next: () => {
        const { activeSignal, currentBlockIndex } = get();
        const len = activeSignal?.schedule?.length || 0;
        if (!activeSignal || len <= 1) return;
        const newIndex = (currentBlockIndex + 1) % len;
        set({
          currentBlockIndex: newIndex,
          currentBlockId: activeSignal.schedule[newIndex].id
        });
      },

      previous: () => {
        const { activeSignal, currentBlockIndex } = get();
        const len = activeSignal?.schedule?.length || 0;
        if (!activeSignal || len <= 1) return;
        const newIndex = (currentBlockIndex - 1 + len) % len;
        set({
          currentBlockIndex: newIndex,
          currentBlockId: activeSignal.schedule[newIndex].id
        });
      },

      jumpTo: (blockId: string) => {
        const { activeSignal } = get();
        if (!activeSignal) return;
        
        const index = activeSignal.schedule.findIndex(b => b.id === blockId);
        if (index !== -1) {
          set({
            currentBlockIndex: index,
            currentBlockId: blockId
          });
        }
      },

      reorder: (fromIndex: number, toIndex: number) => {
        const { activeSignal, currentBlockId } = get();
        if (!activeSignal) return;

        const schedule = [...activeSignal.schedule];
        const [moved] = schedule.splice(fromIndex, 1);
        schedule.splice(toIndex, 0, moved);

        const newSchedule = recalculateOffsets(schedule);
        
        let newIndex = 0;
        let newBlockId = currentBlockId;

        if (currentBlockId) {
          newIndex = newSchedule.findIndex(b => b.id === currentBlockId);
          if (newIndex === -1) {
            newIndex = 0; // Invariant: If current block disappeared due to deduplication, reset to 0
            newBlockId = newSchedule[0]?.id || null;
          }
        }

        const updatedSignal = { ...activeSignal, schedule: newSchedule, updated_at: new Date().toISOString() };
        set((state) => ({
          activeSignal: updatedSignal,
          savedSignalsById: syncSavedIfAlreadySaved(state.savedSignalsById, updatedSignal),
          currentBlockIndex: newIndex,
          currentBlockId: newBlockId
        }));

        // Optimistic persistence
        persistScheduleMutation(activeSignal.id, newSchedule.map(b => b.id));
        logSignalEvent(activeSignal.id, null, 'block_reordered', { fromIndex, toIndex });
      },

      moveChannelGroup: (channelKey: string, direction: 'up' | 'down') => {
        const { activeSignal, currentBlockId } = get();
        if (!activeSignal) return;
        const normKey = channelKey.trim().toLowerCase();

        const groups: { key: string; blocks: ScheduleBlock[] }[] = [];
        const byKey = new Map<string, { key: string; blocks: ScheduleBlock[] }>();
        for (const blk of activeSignal.schedule) {
          const chName =
            blk.contentItem.channelTitle ||
            (blk.contentItem as any).channelName ||
            activeSignal.name ||
            'canal original';
          const k = chName.trim().toLowerCase();
          let g = byKey.get(k);
          if (!g) {
            g = { key: k, blocks: [] };
            byKey.set(k, g);
            groups.push(g);
          }
          g.blocks.push(blk);
        }

        const idx = groups.findIndex((g) => g.key === normKey);
        if (idx === -1) return;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= groups.length) return;

        const [moved] = groups.splice(idx, 1);
        groups.splice(targetIdx, 0, moved);

        const flat = groups.flatMap((g) => g.blocks);
        const newSchedule = recalculateOffsets(flat);
        let newIndex = currentBlockId ? newSchedule.findIndex((b) => b.id === currentBlockId) : 0;
        let newBlockId = currentBlockId;
        if (newIndex === -1) {
          newIndex = 0;
          newBlockId = newSchedule[0]?.id || null;
        }

        const updatedSignal = { ...activeSignal, schedule: newSchedule, updated_at: new Date().toISOString() };
        set((state) => ({
          activeSignal: updatedSignal,
          savedSignalsById: syncSavedIfAlreadySaved(state.savedSignalsById, updatedSignal),
          currentBlockIndex: newIndex,
          currentBlockId: newBlockId
        }));
        persistScheduleMutation(activeSignal.id, newSchedule.map((b) => b.id));
      },

      removeChannelGroup: (channelKey: string) => {
        const { activeSignal, currentBlockId } = get();
        if (!activeSignal) return;
        const normKey = channelKey.trim().toLowerCase();

        const remaining = activeSignal.schedule.filter((blk) => {
          const chName =
            blk.contentItem.channelTitle ||
            (blk.contentItem as any).channelName ||
            activeSignal.name ||
            'canal original';
          return chName.trim().toLowerCase() !== normKey;
        });

        const newSchedule = recalculateOffsets(remaining);
        let newIndex = currentBlockId ? newSchedule.findIndex((b) => b.id === currentBlockId) : 0;
        let newBlockId = currentBlockId;
        if (newIndex === -1) {
          newIndex = 0;
          newBlockId = newSchedule[0]?.id || null;
        }

        const updatedSignal = { ...activeSignal, schedule: newSchedule, updated_at: new Date().toISOString() };
        set((state) => ({
          activeSignal: updatedSignal,
          savedSignalsById: syncSavedIfAlreadySaved(state.savedSignalsById, updatedSignal),
          currentBlockIndex: Math.max(0, newIndex),
          currentBlockId: newBlockId
        }));
        persistScheduleMutation(activeSignal.id, newSchedule.map((b) => b.id));
      },

      remove: (blockId: string) => {
        const { activeSignal, currentBlockId } = get();
        if (!activeSignal) return;

        const schedule = activeSignal.schedule.filter(b => b.id !== blockId);
        const newSchedule = recalculateOffsets(schedule);
        
        let newIndex = 0;
        let newBlockId = currentBlockId;
        
        if (currentBlockId === blockId || newSchedule.findIndex(b => b.id === currentBlockId) === -1) {
          // If we deleted the current playing block, skip to next (which is now at the old index)
          const oldIndex = activeSignal.schedule.findIndex(b => b.id === blockId);
          newIndex = Math.min(oldIndex, newSchedule.length - 1);
          newBlockId = newSchedule[newIndex]?.id || null;
        } else {
          newIndex = newSchedule.findIndex(b => b.id === currentBlockId);
        }

        const updatedSignal = { ...activeSignal, schedule: newSchedule, updated_at: new Date().toISOString() };
        set((state) => ({
          activeSignal: updatedSignal,
          savedSignalsById: syncSavedIfAlreadySaved(state.savedSignalsById, updatedSignal),
          currentBlockIndex: Math.max(0, newIndex),
          currentBlockId: newBlockId
        }));

        // Optimistic persistence
        persistScheduleMutation(activeSignal.id, newSchedule.map(b => b.id));
        logSignalEvent(activeSignal.id, blockId, 'block_removed');
      },

      replace: (blockId: string, newBlock: ScheduleBlock) => {
        const { activeSignal, currentBlockId } = get();
        if (!activeSignal) return;

        const schedule = [...activeSignal.schedule];
        const index = schedule.findIndex(b => b.id === blockId);
        if (index !== -1) {
          schedule[index] = newBlock;
          const newSchedule = recalculateOffsets(schedule);
          
          let newIndex = newSchedule.findIndex(b => b.id === currentBlockId);
          let newBlockId = currentBlockId;
          
          if (currentBlockId === blockId) {
            newIndex = newSchedule.findIndex(b => b.id === newBlock.id);
            newBlockId = newBlock.id;
          }

          set({
            activeSignal: { ...activeSignal, schedule: newSchedule },
            currentBlockIndex: Math.max(0, newIndex),
            currentBlockId: newBlockId
          });

          // Optimistic persistence
          persistScheduleMutation(activeSignal.id, newSchedule.map(b => b.id));
          logSignalEvent(activeSignal.id, blockId, 'block_replaced');
        }
      },

      insert: (block: ScheduleBlock, afterPosition: number) => {
        const { activeSignal, currentBlockId } = get();
        if (!activeSignal) return;

        const schedule = [...activeSignal.schedule];
        schedule.splice(afterPosition + 1, 0, block);
        
        const newSchedule = recalculateOffsets(schedule);
        let newIndex = newSchedule.findIndex(b => b.id === currentBlockId);
        let newBlockId = currentBlockId;
        
        if (newIndex === -1) {
          newIndex = 0;
          newBlockId = newSchedule[0]?.id || null;
        }

        const updatedSignal = { ...activeSignal, schedule: newSchedule, updated_at: new Date().toISOString() };
        set((state) => ({
          activeSignal: updatedSignal,
          savedSignalsById: syncSavedIfAlreadySaved(state.savedSignalsById, updatedSignal),
          currentBlockIndex: newIndex,
          currentBlockId: newBlockId
        }));

        // Optimistic persistence
        persistScheduleMutation(activeSignal.id, newSchedule.map(b => b.id));
        logSignalEvent(activeSignal.id, block.id, 'surprise_inserted');
      }
    }),
    {
      name: 'youapp_tv_signal_store',
      storage: createJSONStorage(() => ({
        getItem: (name: string) => {
          try {
            return window.localStorage.getItem(name);
          } catch {
            return null;
          }
        },
        setItem: (name: string, value: string) => {
          try {
            window.localStorage.setItem(name, value);
          } catch {
            // QuotaExceededError en móviles: podar señales guardadas más antiguas y reintentar
            try {
              const parsed = JSON.parse(value);
              if (parsed?.state?.savedSignalsById && typeof parsed.state.savedSignalsById === 'object') {
                const entries = Object.entries(parsed.state.savedSignalsById as Record<string, any>)
                  .sort((a, b) => {
                    const ta = new Date(b[1]?.updated_at || b[1]?.created_at || 0).getTime();
                    const tb = new Date(a[1]?.updated_at || a[1]?.created_at || 0).getTime();
                    return ta - tb;
                  })
                  .slice(0, 15);
                parsed.state.savedSignalsById = Object.fromEntries(entries);
                window.localStorage.setItem(name, JSON.stringify(parsed));
              }
            } catch {
              // Nunca romper la reproducción por cuota de localStorage
            }
          }
        },
        removeItem: (name: string) => {
          try {
            window.localStorage.removeItem(name);
          } catch {
            // ignore
          }
        }
      })),
    }
  )
);
