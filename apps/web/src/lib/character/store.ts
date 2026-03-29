import { create } from 'zustand';
import type {
  CharacterState,
  DialogueTurn,
  CharacterMemory,
  ActionTag,
  ActorTurn,
  VisemeEvent,
  CharacterRuntimeDetails,
} from './types';
import { AZURE_BLEND_SHAPE_NAMES, VISEME_BLENDSHAPE_MAP } from './types';

// ─── Store Shape ──────────────────────────────────────────────────────────────
interface CharacterStore {
  // All active character instances keyed by instanceId
  characters: Record<string, CharacterState>;

  // Current player position in world space for orientation / movement intents
  playerPosition: [number, number, number] | null;

  // Dialogue history per character
  dialogueHistory: Record<string, DialogueTurn[]>;

  // Memory per character
  memory: Record<string, CharacterMemory>;

  // Which character the player is currently interacting with
  activeInteractionId: string | null;

  // Pending actor turn being streamed/processed
  pendingTurn: { instanceId: string; partial: string } | null;

  // ─── Actions ───────────────────────────────────────────────────────────────
  spawnCharacter: (
    instanceId: string,
    archetypeId: string,
    spawnAnchor: string,
    position: [number, number, number],
    sceneRole?: string,
    runtimeDetails?: CharacterRuntimeDetails
  ) => void;

  despawnCharacter: (instanceId: string) => void;

  setCharacterPosition: (instanceId: string, position: [number, number, number]) => void;

  setPlayerPosition: (position: [number, number, number] | null) => void;

  setAction: (instanceId: string, action: ActionTag) => void;

  applyActorTurn: (instanceId: string, turn: ActorTurn) => void;

  applyVisemeEvent: (instanceId: string, event: VisemeEvent) => void;

  clearBlendshapes: (instanceId: string) => void;

  setListening: (instanceId: string, isListening: boolean) => void;

  setSpeaking: (instanceId: string, isSpeaking: boolean) => void;

  addDialogueTurn: (instanceId: string, turn: DialogueTurn) => void;

  // Bulk-restore dialogue history from Convex on world resume.
  // Keyed by characterInstanceId (Convex _id), mapped back to instanceId via the provided map.
  restoreDialogueHistory: (historyByConvexId: Record<string, DialogueTurn[]>, convexIdToInstanceId: Record<string, string>) => void;

  // Bulk-restore memory from Convex on world resume.
  restoreMemory: (memoryByInstanceId: Record<string, CharacterMemory>) => void;

  setActiveInteraction: (instanceId: string | null) => void;

  updateMemorySummary: (instanceId: string, summary: string, atTurn: number) => void;

  updateCharacterRuntimeDetails: (
    instanceId: string,
    runtimeDetails: Partial<CharacterRuntimeDetails>
  ) => void;

  resetWorldState: () => void;
}

// ─── Default Character State Factory ─────────────────────────────────────────
function defaultCharacterState(
  instanceId: string,
  archetypeId: string,
  spawnAnchor: string,
  position: [number, number, number],
  sceneRole = 'companion',
  runtimeDetails?: CharacterRuntimeDetails
): CharacterState {
  return {
    instanceId,
    archetypeId,
    spawnAnchor,
    position,
    facingTarget: null,
    displayName: runtimeDetails?.displayName,
    roleLabel: runtimeDetails?.roleLabel,
    personaPrompt: runtimeDetails?.personaPrompt,
    contentSummary: runtimeDetails?.contentSummary,
    sourcePrompt: runtimeDetails?.sourcePrompt,
    voiceProfileId: runtimeDetails?.voiceProfileId,
    generatedAvatarUrl: runtimeDetails?.generatedAvatarUrl,
    generatedAvatarPreviewUrl: runtimeDetails?.generatedAvatarPreviewUrl,
    generatedRiggedAvatarUrl: runtimeDetails?.generatedRiggedAvatarUrl,
    trust: 50,
    tension: 0,
    mood: 'neutral',
    lastFocalTarget: null,
    sceneRole,
    currentAction: 'idle',
    isSpeaking: false,
    isListening: false,
    blendshapeWeights: {},
  };
}

const LOCOMOTION_ACTIONS = new Set<ActionTag>([
  'walk_to_anchor',
  'take_small_step_closer',
  'small_step_back',
  'face_player',
  'turn_to_target',
]);

function resolveCurrentAction(turn: ActorTurn): ActionTag {
  if (LOCOMOTION_ACTIONS.has(turn.movement_intent)) {
    return turn.movement_intent;
  }

  return turn.gesture !== 'idle' ? turn.gesture : turn.movement_intent;
}

export function buildBlendshapeMap(event: VisemeEvent): Record<string, number> {
  if (event.blendShapeWeights && event.blendShapeWeights.length > 0) {
    return event.blendShapeWeights.reduce<Record<string, number>>((acc, weight, index) => {
      const name = AZURE_BLEND_SHAPE_NAMES[index];
      if (name) {
        acc[name] = weight;
      }
      acc[`morphTarget${index}`] = weight;
      return acc;
    }, {});
  }

  const visemeName = VISEME_BLENDSHAPE_MAP[event.visemeId];
  return visemeName ? { [visemeName]: 1 } : {};
}

// ─── Zustand Store ────────────────────────────────────────────────────────────
export const useCharacterStore = create<CharacterStore>((set) => ({
  characters: {},
  playerPosition: null,
  dialogueHistory: {},
  memory: {},
  activeInteractionId: null,
  pendingTurn: null,

  spawnCharacter: (instanceId, archetypeId, spawnAnchor, position, sceneRole, runtimeDetails) =>
    set((state) => ({
      characters: {
        ...state.characters,
        [instanceId]: defaultCharacterState(
          instanceId,
          archetypeId,
          spawnAnchor,
          position,
          sceneRole,
          runtimeDetails
        ),
      },
      dialogueHistory: { ...state.dialogueHistory, [instanceId]: [] },
      memory: {
        ...state.memory,
        [instanceId]: { instanceId, entries: [], summary: '', lastSummarizedAt: 0 },
      },
    })),

  despawnCharacter: (instanceId) =>
    set((state) => {
      const { [instanceId]: _c, ...characters } = state.characters;
      const { [instanceId]: _d, ...dialogueHistory } = state.dialogueHistory;
      const { [instanceId]: _m, ...memory } = state.memory;
      return {
        characters,
        dialogueHistory,
        memory,
        activeInteractionId:
          state.activeInteractionId === instanceId ? null : state.activeInteractionId,
      };
    }),

  setCharacterPosition: (instanceId, position) =>
    set((state) => {
      const char = state.characters[instanceId];
      if (!char) return {};
      const [x, y, z] = char.position;
      if (x === position[0] && y === position[1] && z === position[2]) return {};
      return {
        characters: {
          ...state.characters,
          [instanceId]: { ...char, position },
        },
      };
    }),

  setPlayerPosition: (position) =>
    set((state) => {
      const current = state.playerPosition;
      if (
        current &&
        position &&
        current[0] === position[0] &&
        current[1] === position[1] &&
        current[2] === position[2]
      ) {
        return {};
      }

      if (current === null && position === null) {
        return {};
      }

      return { playerPosition: position };
    }),

  setAction: (instanceId, action) =>
    set((state) => {
      const char = state.characters[instanceId];
      if (!char) return {};
      return {
        characters: {
          ...state.characters,
          [instanceId]: { ...char, currentAction: action },
        },
      };
    }),

  applyActorTurn: (instanceId, turn) =>
    set((state) => {
      const char = state.characters[instanceId];
      if (!char) return {};
      const mem = state.memory[instanceId];
      return {
        characters: {
          ...state.characters,
          [instanceId]: {
            ...char,
            mood: turn.emotion,
            currentAction: resolveCurrentAction(turn),
            trust: Math.max(0, Math.min(100, char.trust + (turn.state_delta.trust ?? 0))),
            tension: Math.max(0, Math.min(1, char.tension + (turn.state_delta.tension ?? 0))),
          },
        },
        memory: {
          ...state.memory,
          [instanceId]: {
            ...mem,
            entries: turn.memory_write
              ? [...mem.entries, turn.memory_write]
              : mem.entries,
          },
        },
      };
    }),

  applyVisemeEvent: (instanceId, event) =>
    set((state) => {
      const char = state.characters[instanceId];
      if (!char) return {};
      const nextBlendshapeWeights = buildBlendshapeMap(event);
      if (Object.keys(nextBlendshapeWeights).length === 0) {
        console.warn('[lip-sync] viseme event produced no blendshape weights', {
          instanceId,
          visemeId: event.visemeId,
          hasBlendShapeWeights: Boolean(event.blendShapeWeights?.length),
        });
      }
      return {
        characters: {
          ...state.characters,
          [instanceId]: { ...char, blendshapeWeights: nextBlendshapeWeights },
        },
      };
    }),

  clearBlendshapes: (instanceId) =>
    set((state) => {
      const char = state.characters[instanceId];
      if (!char) return {};
      return {
        characters: { ...state.characters, [instanceId]: { ...char, blendshapeWeights: {} } },
      };
    }),

  setListening: (instanceId, isListening) =>
    set((state) => {
      const char = state.characters[instanceId];
      if (!char) return {};
      return {
        characters: { ...state.characters, [instanceId]: { ...char, isListening } },
      };
    }),

  setSpeaking: (instanceId, isSpeaking) =>
    set((state) => {
      const char = state.characters[instanceId];
      if (!char) return {};
      return {
        characters: { ...state.characters, [instanceId]: { ...char, isSpeaking } },
      };
    }),
  addDialogueTurn: (instanceId, turn) =>
    set((state) => {
      if (!state.characters[instanceId]) return {};
      return {
        dialogueHistory: {
          ...state.dialogueHistory,
          [instanceId]: [...(state.dialogueHistory[instanceId] ?? []), turn],
        },
      };
    }),

  restoreDialogueHistory: (historyByConvexId, convexIdToInstanceId) =>
    set((state) => {
      const restored: Record<string, DialogueTurn[]> = { ...state.dialogueHistory };
      for (const [convexId, turns] of Object.entries(historyByConvexId)) {
        const instanceId = convexIdToInstanceId[convexId];
        if (!instanceId) continue;
        // Only restore if we don't already have history (don't overwrite live turns)
        if (!restored[instanceId] || restored[instanceId].length === 0) {
          restored[instanceId] = turns;
        }
      }
      return { dialogueHistory: restored };
    }),

  restoreMemory: (memoryByInstanceId) =>
    set((state) => {
      const restored: Record<string, CharacterMemory> = { ...state.memory };
      for (const [instanceId, mem] of Object.entries(memoryByInstanceId)) {
        if (!restored[instanceId] || (!restored[instanceId].entries.length && !restored[instanceId].summary)) {
          restored[instanceId] = mem;
        }
      }
      return { memory: restored };
    }),

  setActiveInteraction: (instanceId) =>
    set(() => ({ activeInteractionId: instanceId })),

  updateMemorySummary: (instanceId, summary, atTurn) =>
    set((state) => {
      const memoryEntry = state.memory[instanceId];
      if (!memoryEntry || !state.characters[instanceId]) return {};
      return {
        memory: {
          ...state.memory,
          [instanceId]: {
            ...memoryEntry,
            summary,
            lastSummarizedAt: atTurn,
          },
        },
      };
    }),

  updateCharacterRuntimeDetails: (instanceId, runtimeDetails) =>
    set((state) => {
      const character = state.characters[instanceId];
      if (!character) return {};

      console.info('[character-runtime] updating runtime details', {
        instanceId,
        generatedAvatarUrl: runtimeDetails.generatedAvatarUrl ?? null,
        generatedRiggedAvatarUrl: runtimeDetails.generatedRiggedAvatarUrl ?? null,
        generatedAvatarPreviewUrl: runtimeDetails.generatedAvatarPreviewUrl ?? null,
      });

      return {
        characters: {
          ...state.characters,
          [instanceId]: {
            ...character,
            ...runtimeDetails,
          },
        },
      };
    }),

  resetWorldState: () =>
    set(() => ({
      characters: {},
      dialogueHistory: {},
      memory: {},
      activeInteractionId: null,
      pendingTurn: null,
    })),
}));
