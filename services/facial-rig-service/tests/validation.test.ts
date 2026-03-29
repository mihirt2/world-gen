import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFacialRigRequest } from '../src/api/validation.js';

test('validateFacialRigRequest validates a good request', () => {
  const result = validateFacialRigRequest({
    glbUrl: 'https://example.com/avatar.glb',
    previewUrl: 'https://example.com/preview.png',
    requestId: 'custom_character_1',
    displayName: 'Example Character',
    contentSummary: 'summary',
    systemPrompt: 'prompt',
    animationPlan: ['idle breathing'],
    requiredMorphTargets: ['jawOpen'],
  });

  assert.equal(result.requestId, 'custom_character_1');
  assert.deepEqual(result.requiredMorphTargets, ['jawOpen']);
});

test('validateFacialRigRequest rejects malformed input', () => {
  assert.throws(() =>
    validateFacialRigRequest({
      requestId: 'x',
    })
  , /glbUrl is required/i);
});
