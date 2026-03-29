import { beforeEach, describe, expect, it } from 'vitest';
import { useCharacterStore } from './store';

describe('character store', () => {
  beforeEach(() => {
    useCharacterStore.setState({
      characters: {},
      playerPosition: [0, 0.5, 4],
      dialogueHistory: {},
      memory: {},
      activeInteractionId: null,
      pendingTurn: null,
    });
  });

  it('applies actor turns with clamped trust and tension updates', () => {
    const store = useCharacterStore.getState();
    store.spawnCharacter('elara_01', 'young_supportive_wizard', 'anchor_npc_01', [0, 0, 0]);

    useCharacterStore.getState().applyActorTurn('elara_01', {
      spoken_text: 'Stay close.',
      emotion: 'warm',
      gesture: 'talk_calm',
      movement_intent: 'take_small_step_closer',
      memory_write: 'The player seems cautious but cooperative.',
      state_delta: {
        trust: 60,
        tension: -5,
      },
    });

    const updated = useCharacterStore.getState().characters.elara_01;
    const memory = useCharacterStore.getState().memory.elara_01;

    expect(updated.mood).toBe('warm');
    expect(updated.currentAction).toBe('take_small_step_closer');
    expect(updated.trust).toBe(100);
    expect(updated.tension).toBe(0);
    expect(memory.entries).toEqual(['The player seems cautious but cooperative.']);
  });

  it('ignores viseme and speaking updates for unknown characters', () => {
    const before = useCharacterStore.getState().characters;

    useCharacterStore.getState().applyVisemeEvent('missing', {
      visemeId: 1,
      audioOffset: 0,
      blendShapeWeights: [0.1, 0.2],
    });
    useCharacterStore.getState().setSpeaking('missing', true);
    useCharacterStore.getState().clearBlendshapes('missing');

    expect(useCharacterStore.getState().characters).toEqual(before);
  });

  it('does not recreate dialogue or memory for despawned characters', () => {
    const store = useCharacterStore.getState();
    store.spawnCharacter('elara_01', 'young_supportive_wizard', 'anchor_npc_01', [0, 0, 0]);
    store.despawnCharacter('elara_01');

    useCharacterStore.getState().addDialogueTurn('elara_01', {
      role: 'npc',
      text: 'Late response',
      timestamp: Date.now(),
    });
    useCharacterStore.getState().updateMemorySummary('elara_01', 'Summary', 4);

    const next = useCharacterStore.getState();
    expect(next.dialogueHistory.elara_01).toBeUndefined();
    expect(next.memory.elara_01).toBeUndefined();
  });

  it('updates runtime details for an existing character without recreating it', () => {
    const store = useCharacterStore.getState();
    store.spawnCharacter('elara_01', 'young_supportive_wizard', 'anchor_npc_01', [0, 0, 0]);

    const beforeMemory = useCharacterStore.getState().memory.elara_01;
    useCharacterStore.getState().updateCharacterRuntimeDetails('elara_01', {
      generatedAvatarUrl: 'https://example.com/generated/elara.glb',
      generatedRiggedAvatarUrl: 'https://example.com/generated/elara_rigged.glb',
      generatedAvatarPreviewUrl: 'https://example.com/generated/elara.webp',
    });

    const updated = useCharacterStore.getState().characters.elara_01;
    const afterMemory = useCharacterStore.getState().memory.elara_01;

    expect(updated.generatedAvatarUrl).toBe('https://example.com/generated/elara.glb');
    expect(updated.generatedRiggedAvatarUrl).toBe(
      'https://example.com/generated/elara_rigged.glb'
    );
    expect(updated.generatedAvatarPreviewUrl).toBe(
      'https://example.com/generated/elara.webp'
    );
    expect(afterMemory).toBe(beforeMemory);
  });
});
