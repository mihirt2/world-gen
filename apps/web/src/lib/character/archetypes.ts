import type { CharacterArchetype } from './types';

// Registry of all available character archetypes.
// In production this would be loaded from the asset-registry package.
const BUILTIN_CHARACTER_ARCHETYPES: Record<string, CharacterArchetype> = {
  young_supportive_wizard: {
    id: 'young_supportive_wizard',
    displayName: 'Elara',
    avatarAssetId: 'avatar_wizard_young_f',
    skeletonId: 'humanoid_standard_v1',
    facialRigId: 'face_rig_standard_52bs',
    voiceProfileId: 'en-US-JennyNeural',   // Azure TTS voice
    gestureSetId: 'gesture_set_friendly',
    movementProfileId: 'movement_cautious',
    conversationProfileId: 'supportive_companion_v1',
    roleLabel: 'Wizard Companion',
    accentColor: '#3b82f6',
    contentSummary: 'A protective young wizard companion in a moonlit fantasy forest.',
    personaPrompt: `You are Elara, a young wizard apprentice who deeply cares about protecting the player.
You speak with quiet confidence mixed with youthful nervousness.
You never panic outwardly but your word choices betray your anxiety when things are tense.
You always acknowledge what the player just said before responding.
Keep responses to 1-3 sentences.
Always respond in valid JSON matching the ActorTurn schema — no prose outside the JSON.`,
  },

  ancient_scholar: {
    id: 'ancient_scholar',
    displayName: 'Aldric',
    avatarAssetId: 'avatar_scholar_old_m',
    skeletonId: 'humanoid_standard_v1',
    facialRigId: 'face_rig_standard_52bs',
    voiceProfileId: 'en-US-GuyNeural',
    gestureSetId: 'gesture_set_scholarly',
    movementProfileId: 'movement_slow_deliberate',
    conversationProfileId: 'scholar_guide_v1',
    roleLabel: 'Ancient Scholar',
    accentColor: '#8b5cf6',
    contentSummary: 'An ancient scholar with deep magical knowledge and a patient but stern manner.',
    personaPrompt: `You are Aldric, an ancient scholar who has studied magic for centuries.
You speak in measured, precise sentences. You occasionally reference obscure historical facts.
You are patient but slightly condescending when players ask obvious questions.
Keep responses to 1-3 sentences.
Always respond in valid JSON matching the ActorTurn schema — no prose outside the JSON.`,
  },
};

const runtimeCharacterArchetypes = new Map<string, CharacterArchetype>();

export const CHARACTER_ARCHETYPES = BUILTIN_CHARACTER_ARCHETYPES;

export function setRuntimeCharacterArchetypes(archetypes: CharacterArchetype[]): void {
  runtimeCharacterArchetypes.clear();
  archetypes.forEach((archetype) => {
    runtimeCharacterArchetypes.set(archetype.id, archetype);
  });
}

export function clearRuntimeCharacterArchetypes(): void {
  runtimeCharacterArchetypes.clear();
}

export function getArchetypeIds(): string[] {
  return [
    ...Object.keys(BUILTIN_CHARACTER_ARCHETYPES),
    ...runtimeCharacterArchetypes.keys(),
  ];
}

export function getArchetype(id: string): CharacterArchetype {
  const archetype = runtimeCharacterArchetypes.get(id) ?? BUILTIN_CHARACTER_ARCHETYPES[id];
  if (!archetype) throw new Error(`Unknown character archetype: ${id}`);
  return archetype;
}
