import { create } from 'zustand';
import type {
  CharacterState,
  DialogueTurn,
  CharacterMemory,
  ActionTag,
  EmotionTag,
  ActorTurn,
  VisemeEvent,
} from './types';

// ─── Store Shape ──────────────────────────────────────────────────────────────
interface CharacterStore {
  // All active character instances keyed by instanceId
  characters: Record<string, CharacterState>;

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
    sceneRole?: string
  ) => void;

  despawnCharacter: (instanceId: string) => void;

  setAction: (instanceId: string, action: ActionTag) => void;

  applyActorTurn: (instanceId: string, turn: ActorTurn) => void;

  applyVisemeEvent: (instanceId: string, event: VisemeEvent) => void;

  clearBlendshapes: (instanceId: string) => void;

  setListening: (instanceId: string, isListening: boolean) => void;

  setSpeaking: (instanceId: string, isSpeaking: boolean) => void;

  addDialogueTurn: (instanceId: string, turn: DialogueTurn) => void;

  setActiveInteraction: (instanceId: string | null) => void;

  updateMemorySummary: (instanceId: string, summary: string, atTurn: number) => void;
}

// ─── Default Character State Factory ─────────────────────────────────────────
function defaultCharacterState(
  instanceId: string,
  archetypeId: string,
  spawnAnchor: string,
  position: [number, number, number],
  sceneRole = 'companion'
): CharacterState {
  return {
    instanceId,
    archetypeId,
    spawnAnchor,
    position,
    facingTarget: null,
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

// ─── Zustand Store ────────────────────────────────────────────────────────────
export const useCharacterStore = create<CharacterStore>((set) => ({
  characters: {},
  dialogueHistory: {},
  memory: {},
  activeInteractionId: null,
  pendingTurn: null,

  spawnCharacter: (instanceId, archetypeId, spawnAnchor, position, sceneRole) =>
    set((state) => ({
      characters: {
        ...state.characters,
        [instanceId]: defaultCharacterState(instanceId, archetypeId, spawnAnchor, position, sceneRole),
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
      return { characters, dialogueHistory, memory };
    }),

  setAction: (instanceId, action) =>
    set((state) => ({
      characters: {
        ...state.characters,
        [instanceId]: { ...state.characters[instanceId], currentAction: action },
      },
    })),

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
            currentAction: turn.movement_intent,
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
      // event.blendShapeWeights is an array of 55 weights from Azure 3D blend-shape output
      const blendshapeWeights: Record<string, number> = {};
      if (event.blendShapeWeights) {
        event.blendShapeWeights.forEach((w, i) => {
          blendshapeWeights[`morphTarget${i}`] = w;
        });
      }
      return {
        characters: {
          ...state.characters,
          [instanceId]: { ...char, blendshapeWeights },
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
    set((state) => ({
      dialogueHistory: {
        ...state.dialogueHistory,
        [instanceId]: [...(state.dialogueHistory[instanceId] ?? []), turn],
      },
    })),

  setActiveInteraction: (instanceId) =>
    set(() => ({ activeInteractionId: instanceId })),

  updateMemorySummary: (instanceId, summary, atTurn) =>
    set((state) => ({
      memory: {
        ...state.memory,
        [instanceId]: {
          ...state.memory[instanceId],
          summary,
          lastSummarizedAt: atTurn,
        },
      },
    })),
}));
