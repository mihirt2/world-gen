import { describe, expect, it, vi, afterEach } from 'vitest';
import type { FeedbackRequest } from '@world-gen/vllm-feedback-types';
import { getConfig } from '../src/config.js';
import { generateVllmFeedback } from '../src/vllm.js';

const request: FeedbackRequest = {
  promptType: 'environment',
  prompt: 'Review this render.',
  context: 'Prototype feedback',
  stream: false,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('vLLM feedback client', () => {
  it('parses non-streaming structured output', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  summary: 'Looks good.',
                  suggestions: ['Clarify one landmark.'],
                  warnings: ['Lighting is underspecified.'],
                  followUpQuestions: ['What should be preserved?'],
                  structuredTags: ['environment', 'high-signal'],
                  qualityScore: 82,
                  revisedPrompt: 'Review this render with one stronger landmark and clearer lighting.',
                }),
              },
            },
          ],
        }),
      })
    );

    const response = await generateVllmFeedback(
      request,
      getConfig({
        VLLM_FEEDBACK_MODE: 'vllm',
        VLLM_MODEL: 'Qwen2.5-VL-72B-Instruct',
        VLLM_BASE_URL: 'http://vllm.local/v1',
      })
    );

    expect(response.qualityScore).toBe(82);
    expect(response.summary).toBe('Looks good.');
  });

  it('parses streamed deltas into a final result', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"choices":[{"delta":{"content":"{\\"summary\\":\\"Fine\\",\\"suggestions\\":[\\"Add a landmark\\"],\\"warnings\\":[\\"Keep silhouettes readable\\"],"}}]}\n\n'
          )
        );
        controller.enqueue(
          encoder.encode(
            'data: {"choices":[{"delta":{"content":"\\"followUpQuestions\\":[\\"What should stay fixed?\\"],\\"structuredTags\\":[\\"environment\\"],\\"qualityScore\\":80,\\"revisedPrompt\\":\\"Fine revised prompt\\"}"}}]}\n\n'
          )
        );
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        body: stream,
      })
    );

    const chunks: string[] = [];
    const response = await generateVllmFeedback(
      { ...request, stream: true },
      getConfig({
        VLLM_FEEDBACK_MODE: 'vllm',
        VLLM_MODEL: 'Qwen2.5-VL-72B-Instruct',
        VLLM_BASE_URL: 'http://vllm.local/v1',
      }),
      {
        onToken(delta: string) {
          chunks.push(delta);
        },
      }
    );

    expect(chunks.join('')).toContain('"qualityScore":80');
    expect(response.qualityScore).toBe(80);
  });
});
