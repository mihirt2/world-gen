import type { CharacterArchetype } from './types';

// Registry of all available character archetypes.
// In production this would be loaded from the asset-registry package.
export const CHARACTER_ARCHETYPES: Record<string, CharacterArchetype> = {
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
    personaPrompt: `You are Aldric, an ancient scholar who has studied magic for centuries.
You speak in measured, precise sentences. You occasionally reference obscure historical facts.
You are patient but slightly condescending when players ask obvious questions.
Keep responses to 1-3 sentences.
Always respond in valid JSON matching the ActorTurn schema — no prose outside the JSON.`,
  },
};

export function getArchetype(id: string): CharacterArchetype {
  const archetype = CHARACTER_ARCHETYPES[id];
  if (!archetype) throw new Error(`Unknown character archetype: ${id}`);
  return archetype;
}
