import type { GeneratedCharacterPrompt, GeneratedImageAsset } from './types';

const FAL_QUEUE_BASE = 'https://queue.fal.run';
const DEFAULT_FAL_MODEL = process.env.FAL_FLUX_MODEL?.trim() || 'fal-ai/flux/schnell';

interface FalQueueSubmitResponse {
  request_id?: string;
  response_url?: string;
  status_url?: string;
}

interface FalStatusResponse {
  status?: 'IN_QUEUE' | 'IN_PROGRESS' | 'COMPLETED';
}

interface FalImageResponse {
  images?: Array<{
    url?: string;
  }>;
}

function getFalKey(): string {
  const apiKey = process.env.FAL_KEY;
  if (!apiKey) {
    throw new Error('FAL_KEY is not set');
  }
  return apiKey;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRetryDelayMs(response: Response, attempt: number): number {
  const retryAfterHeader = response.headers.get('retry-after');
  const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : Number.NaN;
  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return retryAfterSeconds * 1000;
  }

  return Math.min(1500 * (attempt + 1), 8000);
}

async function fetchWithFalRetry(
  url: string,
  init: RequestInit,
  retryLabel: string
): Promise<Response> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, init);
    if (response.ok || response.status !== 429 || attempt === 2) {
      return response;
    }

    const retryDelayMs = getRetryDelayMs(response, attempt);
    console.warn('[character-pipeline] fal rate-limited, retrying', {
      retryLabel,
      status: response.status,
      retryDelayMs,
      attempt: attempt + 1,
    });
    await sleep(retryDelayMs);
  }

  throw new Error(`fal request retry loop exhausted for ${retryLabel}`);
}

export async function generateCharacterDesignWithFal(
  prompt: GeneratedCharacterPrompt,
  model = DEFAULT_FAL_MODEL,
  pollIntervalMs = 2500,
  maxPollAttempts = 60
): Promise<GeneratedImageAsset> {
  const apiKey = getFalKey();
  const submitResponse = await fetchWithFalRetry(
    `${FAL_QUEUE_BASE}/${model}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Key ${apiKey}`,
        'Content-Type': 'application/json',
        'X-Fal-Object-Lifecycle-Preference': JSON.stringify({
          expiration_duration_seconds: 3600,
        }),
      },
      body: JSON.stringify({
        prompt: prompt.visualPrompt,
        negative_prompt: prompt.negativePrompt,
        image_size: {
          width: 1024,
          height: 1536,
        },
        num_inference_steps: 28,
        num_images: 1,
        output_format: 'jpeg',
        enable_safety_checker: true,
      }),
    },
    `submit:${prompt.requestId}`
  );

  if (!submitResponse.ok) {
    throw new Error(`fal image generation failed: ${submitResponse.status}`);
  }

  const submitPayload = (await submitResponse.json()) as FalQueueSubmitResponse;
  if (!submitPayload.request_id || !submitPayload.status_url || !submitPayload.response_url) {
    throw new Error('fal image generation did not return queue URLs');
  }

  for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
    await sleep(pollIntervalMs);

    const statusResponse = await fetchWithFalRetry(
      `${submitPayload.status_url}?logs=1`,
      {
        headers: {
          Authorization: `Key ${apiKey}`,
        },
      },
      `status:${submitPayload.request_id}`
    );

    if (!statusResponse.ok) {
      throw new Error(`fal image generation status failed: ${statusResponse.status}`);
    }

    const statusPayload = (await statusResponse.json()) as FalStatusResponse;
    if (statusPayload.status !== 'COMPLETED') {
      continue;
    }

    const resultResponse = await fetchWithFalRetry(
      submitPayload.response_url,
      {
        headers: {
          Authorization: `Key ${apiKey}`,
        },
      },
      `result:${submitPayload.request_id}`
    );

    if (!resultResponse.ok) {
      throw new Error(`fal image generation result failed: ${resultResponse.status}`);
    }

    const resultPayload = (await resultResponse.json()) as FalImageResponse;
    const imageUrl = resultPayload.images?.[0]?.url;
    if (!imageUrl) {
      throw new Error('fal completed without an image URL');
    }

    return {
      jobId: submitPayload.request_id,
      imageUrl,
      provider: 'fal',
      model,
    };
  }

  throw new Error('fal image generation timed out');
}
