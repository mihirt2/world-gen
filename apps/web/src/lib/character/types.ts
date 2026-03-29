// ─── Action Vocabulary ────────────────────────────────────────────────────────
// The ONLY actions the Actor LLM may emit. The runtime maps these to clips/logic.
export const ACTION_VOCABULARY = [
  'idle',
  'face_player',
  'take_small_step_closer',
  'hold_position',
  'walk_to_anchor',
  'look_at_object',
  'look_around',
  'listen_neutral',
  'talk_calm',
  'talk_excited',
  'gesture_reassure',
  'gesture_point',
  'gesture_shrug',
  'turn_to_target',
  'small_step_back',
] as const;

export type ActionTag = (typeof ACTION_VOCABULARY)[number];

// ─── Emotion Vocabulary ───────────────────────────────────────────────────────
export const EMOTION_VOCABULARY = [
  'neutral',
  'calm_supportive',
  'curious',
  'excited',
  'worried',
  'sad',
  'stern',
  'warm',
  'fearful',
] as const;

export type EmotionTag = (typeof EMOTION_VOCABULARY)[number];

// ─── Blendshape Viseme Map ────────────────────────────────────────────────────
// Azure Speech SDK viseme IDs 0–21 mapped to standard blendshape names.
// Consuming code should apply these to the character's face mesh morph targets.
export const VISEME_BLENDSHAPE_MAP: Record<number, string> = {
  0: 'viseme_sil',
  1: 'viseme_PP',
  2: 'viseme_FF',
  3: 'viseme_TH',
  4: 'viseme_DD',
  5: 'viseme_kk',
  6: 'viseme_CH',
  7: 'viseme_SS',
  8: 'viseme_nn',
  9: 'viseme_RR',
  10: 'viseme_aa',
  11: 'viseme_E',
  12: 'viseme_I',
  13: 'viseme_O',
  14: 'viseme_U',
  15: 'viseme_aa',
  16: 'viseme_E',
  17: 'viseme_I',
  18: 'viseme_O',
  19: 'viseme_U',
  20: 'viseme_aa',
  21: 'viseme_O',
};

export const AZURE_BLEND_SHAPE_NAMES = [
  'eyeBlinkLeft',
  'eyeLookDownLeft',
  'eyeLookInLeft',
  'eyeLookOutLeft',
  'eyeLookUpLeft',
  'eyeSquintLeft',
  'eyeWideLeft',
  'eyeBlinkRight',
  'eyeLookDownRight',
  'eyeLookInRight',
  'eyeLookOutRight',
  'eyeLookUpRight',
  'eyeSquintRight',
  'eyeWideRight',
  'jawForward',
  'jawLeft',
  'jawRight',
  'jawOpen',
  'mouthClose',
  'mouthFunnel',
  'mouthPucker',
  'mouthLeft',
  'mouthRight',
  'mouthSmileLeft',
  'mouthSmileRight',
  'mouthFrownLeft',
  'mouthFrownRight',
  'mouthDimpleLeft',
  'mouthDimpleRight',
  'mouthStretchLeft',
  'mouthStretchRight',
  'mouthRollLower',
  'mouthRollUpper',
  'mouthShrugLower',
  'mouthShrugUpper',
  'mouthPressLeft',
  'mouthPressRight',
  'mouthLowerDownLeft',
  'mouthLowerDownRight',
  'mouthUpperUpLeft',
  'mouthUpperUpRight',
  'browDownLeft',
  'browDownRight',
  'browInnerUp',
  'browOuterUpLeft',
  'browOuterUpRight',
  'cheekPuff',
  'cheekSquintLeft',
  'cheekSquintRight',
  'noseSneerLeft',
  'noseSneerRight',
  'tongueOut',
  'headRoll',
  'leftEyeRoll',
  'rightEyeRoll',
] as const;

// ─── Character Archetype ─────────────────────────────────────────────────────
export interface CharacterArchetype {
  id: string;
  displayName: string;
  characterDescription?: string;
  avatarAssetId: string;
  skeletonId: string;
  facialRigId: string;         // which blendshape set to expect
  voiceProfileId: string;      // Azure TTS voice name
  gestureSetId: string;
  movementProfileId: string;
  conversationProfileId: string;
  roleLabel: string;
  accentColor: string;
  contentSummary: string;
  personaPrompt: string;       // system prompt for Actor LLM
}

export interface CharacterRuntimeDetails {
  displayName?: string;
  roleLabel?: string;
  personaPrompt?: string;
  contentSummary?: string;
  sourcePrompt?: string;
  voiceProfileId?: string;
  generatedAvatarUrl?: string;
  generatedAvatarPreviewUrl?: string;
  generatedRiggedAvatarUrl?: string;
}

export interface CharacterSetupDefinition extends CharacterRuntimeDetails {
  instanceId: string;
  archetypeId: string;
  sceneRole: string;
}

// ─── Character Instance State ─────────────────────────────────────────────────
export interface CharacterState {
  instanceId: string;
  archetypeId: string;
  spawnAnchor: string;
  position: [number, number, number];
  facingTarget: string | null;  // instanceId or 'player' or null
  displayName?: string;
  roleLabel?: string;
  personaPrompt?: string;
  contentSummary?: string;
  sourcePrompt?: string;
  voiceProfileId?: string;
  generatedAvatarUrl?: string;
  generatedAvatarPreviewUrl?: string;
  generatedRiggedAvatarUrl?: string;

  // State layer (Section 12.6)
  trust: number;                // 0–100
  tension: number;              // 0–1
  mood: EmotionTag;
  lastFocalTarget: string | null;
  sceneRole: string;

  // Current action being performed
  currentAction: ActionTag;
  isSpeaking: boolean;
  isListening: boolean;

  // Active viseme blendshapes: blendshapeName → weight (0–1)
  blendshapeWeights: Record<string, number>;
}

export interface PlayerRuntimeState {
  position: [number, number, number] | null;
}

// ─── Actor Turn (what the LLM must return) ────────────────────────────────────
export interface ActorTurn {
  spoken_text: string;
  emotion: EmotionTag;
  gesture: ActionTag;
  movement_intent: ActionTag;
  memory_write: string;
  state_delta: {
    trust?: number;
    tension?: number;
  };
}

// ─── Dialogue Turn (stored in history) ───────────────────────────────────────
export interface DialogueTurn {
  role: 'player' | 'npc';
  text: string;
  emotion?: EmotionTag;
  timestamp: number;
}

// ─── Character Memory ─────────────────────────────────────────────────────────
export interface CharacterMemory {
  instanceId: string;
  entries: string[];          // append-only observations
  summary: string;            // compressed by the model periodically
  lastSummarizedAt: number;   // turn index
}

// ─── Dialogue Request Context (sent to Actor LLM) ────────────────────────────
export interface DialogueRequestContext {
  personaSummary: string;
  worldFacts: string[];
  recentTurns: DialogueTurn[];  // last N turns only
  memorySummary: string;
  playerUtterance: string;
  sceneTags: string[];
  characterState: Pick<CharacterState, 'trust' | 'tension' | 'mood'>;
}

// ─── Viseme Event ─────────────────────────────────────────────────────────────
export interface VisemeEvent {
  visemeId: number;
  audioOffset: number;  // in 100-nanosecond units
  blendShapeWeights?: number[];
}
