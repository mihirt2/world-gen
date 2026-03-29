import {
  assertFeedbackRequest,
  assertFeedbackStreamEvent,
  type FeedbackRequest,
  type FeedbackResponse,
} from '@world-gen/vllm-feedback-types';
import type { ServiceConfig } from './config.js';
import { buildMockFeedbackResponse } from './mock.js';
import { generateVllmFeedback } from './vllm.js';

export async function generateFeedback(
  requestInput: FeedbackRequest,
  config: ServiceConfig
): Promise<FeedbackResponse> {
  const request = assertFeedbackRequest(requestInput);
  const effectiveMode = request.mode ?? config.mode;
  if (effectiveMode === 'mock') {
    return buildMockFeedbackResponse(request, config.model);
  }

  return generateVllmFeedback(request, config);
}

function writeSseChunk(write: (chunk: string) => void, data: unknown): void {
  write(`data: ${JSON.stringify(assertFeedbackStreamEvent(data))}\n\n`);
}

export async function streamFeedback(
  requestInput: FeedbackRequest,
  config: ServiceConfig,
  write: (chunk: string) => void
): Promise<void> {
  const request = assertFeedbackRequest(requestInput);
  const effectiveMode = request.mode ?? config.mode;

  writeSseChunk(write, {
    type: 'status',
    message: 'Accepted feedback request.',
  });

  try {
    if (effectiveMode === 'mock') {
      const response = buildMockFeedbackResponse({ ...request, stream: true }, config.model);
      for (const delta of [
        'Analyzing prompt framing. ',
        'Checking constraint clarity. ',
        'Drafting revision. ',
      ]) {
        writeSseChunk(write, {
          type: 'partial',
          field: 'summary',
          value: delta,
        });
      }
      writeSseChunk(write, {
        type: 'complete',
        feedback: response,
      });
      return;
    }

    const response = await generateVllmFeedback(
      { ...request, stream: true },
      config,
      {
        onStatus: async (message: string) => {
          writeSseChunk(write, { type: 'status', message });
        },
        onToken: async (delta: string) => {
          writeSseChunk(write, { type: 'partial', field: 'summary', value: delta });
        },
      }
    );

    writeSseChunk(write, {
      type: 'complete',
      feedback: response,
    });
  } catch (error) {
    writeSseChunk(write, {
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
