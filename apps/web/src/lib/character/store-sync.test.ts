import { beforeEach, describe, expect, it } from 'vitest';
import { useCharacterStore } from './store';

describe('character store sync actions', () => {
  beforeEach(() => {
    useCharacterStore.setState({
      characters: {},
      playerPosition: null,
      dialogueHistory: {},
      memory: {},
      activeInteractionId: null,
      pendingTurn: null,
    });
  });

  it('tracks player and character positions without recreating missing characters', () => {
    const store = useCharacterStore.getState();

    store.spawnCharacter('elara_01', 'young_supportive_wizard', 'anchor_npc_01', [0, 0, -3]);
    store.setPlayerPosition([1, 0.5, 2]);
    store.setCharacterPosition('elara_01', [0.5, 0, -2.5]);
    store.setCharacterPosition('missing', [9, 9, 9]);

    const next = useCharacterStore.getState();
    expect(next.playerPosition).toEqual([1, 0.5, 2]);
    expect(next.characters.elara_01?.position).toEqual([0.5, 0, -2.5]);
    expect(next.characters.missing).toBeUndefined();
  });

  it('prefers gesture animation when movement intent is stationary', () => {
    const store = useCharacterStore.getState();

    store.spawnCharacter('aldric_01', 'ancient_scholar', 'anchor_npc_02', [2.5, 0, -2]);
    store.applyActorTurn('aldric_01', {
      spoken_text: 'Stay focused.',
      emotion: 'stern',
      gesture: 'gesture_point',
      movement_intent: 'hold_position',
      memory_write: 'The player needs direction.',
      state_delta: { trust: 5, tension: -0.2 },
    });

    const next = useCharacterStore.getState();
    expect(next.characters.aldric_01?.mood).toBe('stern');
    expect(next.characters.aldric_01?.currentAction).toBe('gesture_point');
    expect(next.characters.aldric_01?.trust).toBe(55);
    expect(next.characters.aldric_01?.tension).toBe(0);
    expect(next.memory.aldric_01?.entries).toEqual(['The player needs direction.']);
  });

  it('can reset all world-scoped character runtime state before loading another world', () => {
    const store = useCharacterStore.getState();

    store.spawnCharacter('elara_01', 'young_supportive_wizard', 'anchor_npc_01', [0, 0, -3]);
    store.addDialogueTurn('elara_01', {
      role: 'player',
      text: 'Hello there.',
      timestamp: 1,
    });
    store.updateMemorySummary('elara_01', 'The player greeted Elara.', 1);
    store.setActiveInteraction('elara_01');

    store.resetWorldState();

    const next = useCharacterStore.getState();
    expect(next.characters).toEqual({});
    expect(next.dialogueHistory).toEqual({});
    expect(next.memory).toEqual({});
    expect(next.activeInteractionId).toBeNull();
    expect(next.pendingTurn).toBeNull();
  });
});
