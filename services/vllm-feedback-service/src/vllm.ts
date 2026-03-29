import {
  assertFeedbackRequest,
  assertFeedbackResponse,
  type FeedbackRequest,
  type FeedbackResponse,
} from '@world-gen/vllm-feedback-types';
import type { ServiceConfig } from './config.js';

export interface StreamHandlers {
  onStatus?: (message: string) => Promise<void> | void;
  onToken?: (delta: string) => Promise<void> | void;
}

function truncateForLog(value: string, maxChars: number): string {
  if (value.length <= maxChars) {
    return value;
  }

  return `${value.slice(0, maxChars)}\n... [truncated ${value.length - maxChars} chars]`;
}

function logModelIo(
  config: ServiceConfig,
  stage: 'request' | 'response' | 'error',
  payload: Record<string, unknown>
): void {
  if (!config.logModelIo) {
    return;
  }

  const logger = stage === 'error' ? console.error : console.info;
  logger(`[vllm-feedback-service] model-${stage}`, payload);
}

function extractJsonCandidate(raw: string): string {
  const cleaned = raw.replace(/```(?:json)?\n?/g, '').replace(/```/g, '').trim();
  if (!cleaned) return cleaned;

  const firstObjectStart = cleaned.indexOf('{');
  const lastObjectEnd = cleaned.lastIndexOf('}');
  if (firstObjectStart !== -1 && lastObjectEnd > firstObjectStart) {
    return cleaned.slice(firstObjectStart, lastObjectEnd + 1);
  }

  return cleaned;
}

function parseFeedback(raw: string): FeedbackResponse {
  const candidate = extractJsonCandidate(raw);
  return assertFeedbackResponse(JSON.parse(candidate));
}

function buildMessages(request: FeedbackRequest) {
  return [
    {
      role: 'system',
      content: [
        'You are a prompt feedback assistant.',
        'Return JSON only.',
        'The JSON object must contain exactly these keys:',
        'summary, suggestions, warnings, followUpQuestions, structuredTags, qualityScore, revisedPrompt.',
        'suggestions, warnings, followUpQuestions, structuredTags must be arrays of strings.',
        'qualityScore must be a number between 0 and 100.',
      ].join(' '),
    },
    {
      role: 'user',
      content: `Prompt type: ${request.promptType}\nContext: ${request.context ?? 'None provided'}\nPrompt:\n${request.prompt}\n\nReturn JSON only.`,
    },
  ];
}

async function readStreamingCompletion(
  response: Response,
  handlers: StreamHandlers
): Promise<string> {
  const body = response.body;
  if (!body) {
    throw new Error('vLLM streaming response had no body');
  }

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() ?? '';

    for (const chunk of chunks) {
      for (const line of chunk.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (!data || data === '[DONE]') continue;

        const parsed = JSON.parse(data) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const delta = parsed.choices?.[0]?.delta?.content ?? '';
        if (!delta) continue;
        text += delta;
        await handlers.onToken?.(delta);
      }
    }
  }

  return text;
}

export async function generateVllmFeedback(
  requestInput: FeedbackRequest,
  config: ServiceConfig,
  handlers: StreamHandlers = {}
): Promise<FeedbackResponse> {
  const request = assertFeedbackRequest(requestInput);
  const messages = buildMessages(request);
  const upstreamPayload = {
    model: config.model,
    messages,
    temperature: 0.1,
    max_tokens: 1400,
    stream: Boolean(request.stream),
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    await handlers.onStatus?.('Submitting request to vLLM.');
    logModelIo(config, 'request', {
      baseUrl: config.baseUrl,
      promptType: request.promptType,
      stream: upstreamPayload.stream,
      payload: truncateForLog(JSON.stringify(upstreamPayload, null, 2), config.logMaxChars),
    });

    const response = await fetch(`${config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify(upstreamPayload),
      signal: controller.signal,
    });

    if (!response.ok) {
      logModelIo(config, 'error', {
        status: response.status,
        statusText: response.statusText,
      });
      throw new Error(`vLLM feedback request failed: ${response.status}`);
    }

    let rawText = '';
    if (request.stream) {
      await handlers.onStatus?.('Streaming model response.');
      rawText = await readStreamingCompletion(response, handlers);
    } else {
      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = payload.choices?.[0]?.message?.content ?? '';
    }

    logModelIo(config, 'response', {
      raw: truncateForLog(rawText, config.logMaxChars),
    });

    return parseFeedback(rawText);
  } catch (error) {
    logModelIo(config, 'error', {
      message: error instanceof Error ? error.message : String(error),
    });
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
