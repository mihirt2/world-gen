import { describe, expect, it } from 'vitest';
import { buildDialogueContext, shouldSummarizeMemory } from './dialogueContext';
import type { CharacterMemory, CharacterState, DialogueTurn } from '../character/types';

function makeCharacter(): CharacterState {
  return {
    instanceId: 'elara_01',
    archetypeId: 'young_supportive_wizard',
    spawnAnchor: 'anchor_npc_01',
    position: [0, 0, 0],
    facingTarget: 'player',
    trust: 55,
    tension: 0.2,
    mood: 'curious',
    lastFocalTarget: null,
    sceneRole: 'companion',
    currentAction: 'idle',
    isSpeaking: false,
    isListening: false,
    blendshapeWeights: {},
  };
}

describe('dialogueContext', () => {
  it('keeps only the latest eight turns in actor context', () => {
    const history: DialogueTurn[] = Array.from({ length: 10 }, (_, index) => ({
      role: index % 2 === 0 ? 'player' : 'npc',
      text: `turn-${index}`,
      timestamp: index,
    }));

    const context = buildDialogueContext(
      makeCharacter(),
      history,
      { instanceId: 'elara_01', entries: [], summary: 'prior summary', lastSummarizedAt: 0 },
      'What did you hear?',
      ['forest'],
      ['night']
    );

    expect(context.recentTurns).toHaveLength(8);
    expect(context.recentTurns[0]?.text).toBe('turn-2');
    expect(context.recentTurns[7]?.text).toBe('turn-9');
  });

  it('summarizes only when enough turns have passed and memory exists', () => {
    const memory: CharacterMemory = {
      instanceId: 'elara_01',
      entries: ['Player asked about the artifact.'],
      summary: '',
      lastSummarizedAt: 0,
    };

    expect(shouldSummarizeMemory(memory, 9)).toBe(false);
    expect(shouldSummarizeMemory(memory, 10)).toBe(true);
    expect(
      shouldSummarizeMemory(
        { ...memory, entries: [], lastSummarizedAt: 10 },
        20
      )
    ).toBe(false);
  });
});
