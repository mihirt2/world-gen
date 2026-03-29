import { afterEach, describe, expect, it, vi } from 'vitest';

import { requestFeedback } from './feedbackClient';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('requestFeedback', () => {
  it('parses a valid feedback response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          summary: 'Looks solid.',
          suggestions: ['Clarify one landmark.'],
          warnings: [],
          followUpQuestions: [],
          structuredTags: ['environment'],
          qualityScore: 83,
          revisedPrompt: 'Revised prompt.',
        }),
      })
    );

    const response = await requestFeedback({
      promptType: 'environment',
      prompt: 'A flooded station.',
    });

    expect(response.qualityScore).toBe(83);
  });
});
