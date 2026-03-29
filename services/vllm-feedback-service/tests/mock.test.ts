import { describe, expect, it } from 'vitest';
import type { FeedbackRequest } from '@world-gen/vllm-feedback-types';
import { DEFAULT_MODEL } from '../src/config.js';
import { buildMockFeedbackResponse } from '../src/mock.js';
const fixture: FeedbackRequest = {
  promptType: 'environment',
  prompt: 'A moonlit village square with a clocktower and clear player paths.',
};

describe('mock feedback', () => {
  it('builds a valid structured response', () => {
    const response = buildMockFeedbackResponse(fixture, DEFAULT_MODEL);

    expect(response.summary.length).toBeGreaterThan(0);
    expect(response.revisedPrompt).toContain('production-ready');
  });

  it('returns expected structured fields', () => {
    const response = buildMockFeedbackResponse(
      {
        ...fixture,
        promptType: 'character',
        prompt: 'A timid archivist who speaks softly and avoids eye contact.',
      },
      DEFAULT_MODEL
    );

    expect(response.suggestions.length).toBeGreaterThan(0);
    expect(response.structuredTags).toContain('character');
    expect(response.qualityScore).toBeGreaterThan(0);
  });
});
