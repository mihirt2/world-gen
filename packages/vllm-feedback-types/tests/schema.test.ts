import { describe, expect, it } from 'vitest';

import {
  assertFeedbackHealth,
  assertFeedbackRequest,
  assertFeedbackResponse,
  assertFeedbackStreamEvent,
} from '../src/index.js';

describe('vllm feedback types', () => {
  it('accepts a valid request', () => {
    const parsed = assertFeedbackRequest({
      promptType: 'environment',
      prompt: 'Moonlit forest with floating lanterns',
      context: 'Interactive fantasy game',
      mode: 'mock',
      stream: true,
    });

    expect(parsed.promptType).toBe('environment');
  });

  it('rejects an empty prompt', () => {
    expect(() =>
      assertFeedbackRequest({
        promptType: 'character',
        prompt: '',
      })
    ).toThrow('prompt must be a non-empty string');
  });

  it('accepts a valid structured feedback response', () => {
    const parsed = assertFeedbackResponse({
      summary: 'Strong magical setting with room for clearer objectives.',
      suggestions: ['Add one sensory anchor.', 'Clarify time of day.'],
      warnings: ['Prompt is slightly generic.'],
      followUpQuestions: ['Who inhabits this world?'],
      structuredTags: ['fantasy', 'night'],
      qualityScore: 72,
      revisedPrompt: 'A moonlit forest clearing with rune-lit lanterns and a hidden stone archway.',
    });

    expect(parsed.qualityScore).toBe(72);
  });

  it('accepts stream events', () => {
    const parsed = assertFeedbackStreamEvent({
      type: 'complete',
      feedback: {
        summary: 'Good baseline.',
        suggestions: [],
        warnings: [],
        followUpQuestions: [],
        structuredTags: ['baseline'],
        qualityScore: 60,
        revisedPrompt: 'Refined prompt.',
      },
    });

    expect(parsed.type).toBe('complete');
  });

  it('accepts health payloads', () => {
    const parsed = assertFeedbackHealth({
      ok: true,
      mode: 'vllm',
      model: 'Qwen2.5-VL-72B-Instruct',
    });

    expect(parsed.mode).toBe('vllm');
  });
});
