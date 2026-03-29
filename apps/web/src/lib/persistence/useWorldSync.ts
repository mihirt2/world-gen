'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { useCharacterStore } from '@/lib/character/store';
import type { CharacterMemory, DialogueTurn, EmotionTag } from '@/lib/character/types';

export { useConvex } from 'convex/react';

// ─── Remote character shape (mirrors the characterInstances Convex table) ─────
// Used to type the result of useQuery(api.characters.getCharacters) before
// `npx convex dev` generates precise types.
interface RemoteCharacter {
  _id: Id<'characterInstances'>;
  instanceId: string;
  archetypeId: string;
  spawnAnchor: string;
  position: number[];
  trust: number;
  tension: number;
  mood: string;
  sceneRole: string;
  updatedAt: number;
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface WorldSyncConfig {
  worldInstanceId: string;
  sessionId: string;
  enabled: boolean;
}

export interface WorldSyncResult {
  isSyncing: boolean;
  lastSyncedAt: number | null;
  syncError: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Safe cast: returns undefined when the string is clearly not a Convex ID
function toWorldInstanceId(id: string): Id<'worldInstances'> | undefined {
  return id.length > 0 ? (id as Id<'worldInstances'>) : undefined;
}

// Returns a stable identity reference for a plain value so we can compare
// previous snapshot vs current without serializing large blobs every render.
function shallowKey(obj: object): string {
  return JSON.stringify(obj);
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useWorldSync(config: WorldSyncConfig): WorldSyncResult {
  const { worldInstanceId, sessionId, enabled } = config;

  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Track whether the initial load from Convex has been applied so we don't
  // overwrite local state on every re-render.
  const initialLoadDone = useRef(false);

  // Debounce timer ref for outbound pushes
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep a snapshot of characters we last pushed so we only push diffs
  const lastPushedCharactersKey = useRef<string>('');
  const lastPushedDialogueKey = useRef<Record<string, number>>({});

  // Track whether history/memory has been restored from Convex for this world
  const historyRestored = useRef(false);
  const memoryRestored = useRef(false);

  const worldIdTyped = toWorldInstanceId(worldInstanceId);

  useEffect(() => {
    if (enabled && worldInstanceId) {
      useCharacterStore.getState().resetWorldState();
    }

    initialLoadDone.current = false;
    historyRestored.current = false;
    memoryRestored.current = false;
    lastPushedCharactersKey.current = '';
    lastPushedDialogueKey.current = {};

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }
  }, [enabled, sessionId, worldInstanceId]);

  // ─── Convex subscriptions ─────────────────────────────────────────────────
  const remoteCharacters = useQuery(
    api.characters.getCharacters,
    enabled && worldIdTyped ? { worldInstanceId: worldIdTyped } : 'skip'
  ) as RemoteCharacter[] | undefined;

  // Bulk history and memory — fetched once on world load to restore state
  const worldConversationHistory = useQuery(
    api.characters.getWorldConversationHistory,
    enabled && worldIdTyped ? { worldInstanceId: worldIdTyped } : 'skip'
  ) as Record<string, Array<{ role: 'player' | 'npc'; text: string; emotion?: string; timestamp: number }>> | undefined;

  const worldMemories = useQuery(
    api.characters.getWorldMemories,
    enabled && worldIdTyped ? { worldInstanceId: worldIdTyped } : 'skip'
  ) as Array<{ characterInstanceId: Id<'characterInstances'>; entries: string[]; summary: string; lastSummarizedAt: number }> | undefined;

  // ─── Convex mutations ─────────────────────────────────────────────────────
  const upsertCharacter = useMutation(api.characters.upsertCharacter);
  const addConversationTurn = useMutation(api.characters.addConversationTurn);
  const updateMemory = useMutation(api.characters.updateMemory);

  // ─── Zustand store access ─────────────────────────────────────────────────
  const { characters, dialogueHistory, memory, spawnCharacter } = useCharacterStore.getState();

  // ─── 1. On mount: load characters from Convex into Zustand ───────────────
  useEffect(() => {
    if (!enabled || !remoteCharacters || initialLoadDone.current) return;

    initialLoadDone.current = true;
    const currentChars = useCharacterStore.getState().characters;

    for (const rc of remoteCharacters) {
      if (!currentChars[rc.instanceId]) {
        spawnCharacter(
          rc.instanceId,
          rc.archetypeId,
          rc.spawnAnchor,
          rc.position as [number, number, number],
          rc.sceneRole
        );
      }

      // Merge trust/tension/mood/position from Convex into existing entry
      useCharacterStore.setState((state) => ({
        characters: {
          ...state.characters,
          [rc.instanceId]: state.characters[rc.instanceId]
            ? {
                ...state.characters[rc.instanceId],
                trust: rc.trust,
                tension: rc.tension,
                mood: rc.mood as EmotionTag,
                position: rc.position as [number, number, number],
              }
            : state.characters[rc.instanceId],
        },
      }));
    }
  }, [enabled, remoteCharacters, spawnCharacter]);

  // ─── 1b. Restore conversation history from Convex on initial load ─────────
  // Fires after characters are loaded so the convexId→instanceId map is ready.
  useEffect(() => {
    if (!enabled || !remoteCharacters || !worldConversationHistory || historyRestored.current) return;
    if (!initialLoadDone.current) return; // wait for character load to complete first

    historyRestored.current = true;

    // Build a map from Convex characterInstance _id → instanceId (runtime key)
    const convexIdToInstanceId: Record<string, string> = {};
    for (const rc of remoteCharacters) {
      convexIdToInstanceId[rc._id as string] = rc.instanceId;
    }

    // Map raw Convex turns to DialogueTurn shape
    const historyByConvexId: Record<string, DialogueTurn[]> = {};
    for (const [convexId, turns] of Object.entries(worldConversationHistory)) {
      historyByConvexId[convexId] = turns.map((t) => ({
        role: t.role,
        text: t.text,
        emotion: t.emotion as EmotionTag | undefined,
        timestamp: t.timestamp,
      }));
    }

    useCharacterStore.getState().restoreDialogueHistory(historyByConvexId, convexIdToInstanceId);

    // Also seed lastPushedDialogueKey so we don't re-push turns we just loaded
    for (const [convexId, turns] of Object.entries(historyByConvexId)) {
      const instanceId = convexIdToInstanceId[convexId];
      if (instanceId) {
        lastPushedDialogueKey.current[instanceId] = turns.length;
      }
    }
  }, [enabled, remoteCharacters, worldConversationHistory]);

  // ─── 1c. Restore memory from Convex on initial load ───────────────────────
  useEffect(() => {
    if (!enabled || !remoteCharacters || !worldMemories || memoryRestored.current) return;
    if (!initialLoadDone.current) return;

    memoryRestored.current = true;

    // Build convexId → instanceId map
    const convexIdToInstanceId: Record<string, string> = {};
    for (const rc of remoteCharacters) {
      convexIdToInstanceId[rc._id as string] = rc.instanceId;
    }

    const memoryByInstanceId: Record<string, CharacterMemory> = {};
    for (const mem of worldMemories) {
      const instanceId = convexIdToInstanceId[mem.characterInstanceId as string];
      if (!instanceId) continue;
      memoryByInstanceId[instanceId] = {
        instanceId,
        entries: mem.entries,
        summary: mem.summary,
        lastSummarizedAt: mem.lastSummarizedAt,
      };
    }

    useCharacterStore.getState().restoreMemory(memoryByInstanceId);
  }, [enabled, remoteCharacters, worldMemories]);

  // ─── 2. Subscribe to remote pushes and merge into Zustand ────────────────
  useEffect(() => {
    if (!enabled || !remoteCharacters || !initialLoadDone.current) return;

    useCharacterStore.setState((state) => {
      const updated = { ...state.characters };
      for (const rc of remoteCharacters) {
        if (updated[rc.instanceId]) {
          updated[rc.instanceId] = {
            ...updated[rc.instanceId],
            trust: rc.trust,
            tension: rc.tension,
            mood: rc.mood as EmotionTag,
            position: rc.position as [number, number, number],
          };
        }
      }
      return { characters: updated };
    });
  }, [enabled, remoteCharacters]);

  // ─── 3. Subscribe to Zustand and push diffs to Convex (debounced 2s) ─────
  useEffect(() => {
    if (!enabled || !worldIdTyped) return;

    const unsubscribe = useCharacterStore.subscribe((state) => {
      const currentKey = shallowKey(
        Object.values(state.characters).map((c) => ({
          id: c.instanceId,
          trust: c.trust,
          tension: c.tension,
          mood: c.mood,
          position: c.position,
        }))
      );

      // Skip if nothing relevant changed
      if (currentKey === lastPushedCharactersKey.current) return;

      if (debounceTimer.current) clearTimeout(debounceTimer.current);

      debounceTimer.current = setTimeout(async () => {
        lastPushedCharactersKey.current = currentKey;
        setIsSyncing(true);
        setSyncError(null);

        try {
          const snapChars = useCharacterStore.getState().characters;

          await Promise.all(
            Object.values(snapChars).map((c) =>
              upsertCharacter({
                worldInstanceId: worldIdTyped,
                instanceId: c.instanceId,
                archetypeId: c.archetypeId,
                spawnAnchor: c.spawnAnchor,
                position: Array.from(c.position),
                trust: c.trust,
                tension: c.tension,
                mood: c.mood,
                sceneRole: c.sceneRole,
              })
            )
          );

          setLastSyncedAt(Date.now());
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Unknown sync error');
        } finally {
          setIsSyncing(false);
        }
      }, 2000);
    });

    return () => {
      unsubscribe();
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [enabled, worldIdTyped, upsertCharacter]);

  // ─── 4. Push new NPC dialogue turns to Convex ────────────────────────────
  // We watch dialogueHistory and push turns that haven't been persisted yet.
  // We track the last-pushed count per character to detect new entries.
  useEffect(() => {
    if (!enabled || !worldIdTyped) return;

    const unsubscribe = useCharacterStore.subscribe(async (state) => {
      for (const [instanceId, turns] of Object.entries(state.dialogueHistory)) {
        const lastPushed = lastPushedDialogueKey.current[instanceId] ?? 0;
        if (turns.length <= lastPushed) continue;

        const newTurns = turns.slice(lastPushed);
        lastPushedDialogueKey.current[instanceId] = turns.length;

        // We need the Convex character document ID to log turns.
        // Because we may not have it yet, we skip if remoteCharacters hasn't
        // resolved — turns will be caught on the next subscription fire.
        if (!remoteCharacters) continue;

        const remoteChar = remoteCharacters.find((rc) => rc.instanceId === instanceId);
        if (!remoteChar) continue;

        for (const turn of newTurns) {
          try {
            await addConversationTurn({
              worldInstanceId: worldIdTyped,
              characterInstanceId: remoteChar._id,
              sessionId,
              role: turn.role,
              text: turn.text,
              emotion: turn.emotion,
              timestamp: turn.timestamp,
            });
          } catch (err) {
            console.warn('[useWorldSync] addConversationTurn failed:', err);
          }
        }
      }
    });

    return () => unsubscribe();
  }, [enabled, worldIdTyped, sessionId, remoteCharacters, addConversationTurn]);

  // ─── 5. Sync memory entries to Convex ────────────────────────────────────
  useEffect(() => {
    if (!enabled || !worldIdTyped || !remoteCharacters) return;

    const unsubscribe = useCharacterStore.subscribe(async (state) => {
      for (const [instanceId, mem] of Object.entries(state.memory)) {
        if (!mem.entries.length && !mem.summary) continue;

        const remoteChar = remoteCharacters.find((rc) => rc.instanceId === instanceId);
        if (!remoteChar) continue;

        try {
          await updateMemory({
            characterInstanceId: remoteChar._id,
            worldInstanceId: worldIdTyped,
            entries: mem.entries,
            summary: mem.summary,
            lastSummarizedAt: mem.lastSummarizedAt,
          });
        } catch (err) {
          console.warn('[useWorldSync] updateMemory failed:', err);
        }
      }
    });

    return () => unsubscribe();
  }, [enabled, worldIdTyped, remoteCharacters, updateMemory]);

  // Suppress unused-variable warnings for store destructuring above
  void characters;
  void dialogueHistory;
  void memory;

  return { isSyncing, lastSyncedAt, syncError };
}
