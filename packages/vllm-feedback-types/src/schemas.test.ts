import { describe, expect, it } from 'vitest';
import {
  assertFeedbackHealth,
  assertFeedbackRequest,
  assertFeedbackResponse,
} from './index.js';

describe('vllm-feedback schemas', () => {
  it('accepts a valid feedback request', () => {
    const parsed = assertFeedbackRequest({
      promptType: 'scene_edit',
      prompt: 'Increase the contrast around the focal shrine.',
      mode: 'mock',
    });

    expect(parsed.promptType).toBe('scene_edit');
  });

  it('rejects empty prompts', () => {
    expect(() => assertFeedbackRequest({ promptType: 'environment', prompt: '' })).toThrow();
  });

  it('accepts feedback payloads', () => {
    const response = assertFeedbackResponse({
      summary: 'Good baseline prompt.',
      suggestions: ['Add one specific landmark.'],
      warnings: [],
      followUpQuestions: ['Who occupies the scene?'],
      structuredTags: ['fantasy'],
      qualityScore: 0.8,
      revisedPrompt: 'A stronger revised prompt.',
    });

    expect(response.qualityScore).toBe(0.8);
  });

  it('accepts health payloads', () => {
    const health = assertFeedbackHealth({
      ok: true,
      mode: 'mock',
      model: 'Qwen2.5-VL-72B-Instruct',
    });

    expect(health.ok).toBe(true);
  });
});
