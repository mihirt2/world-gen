import OpenAI from 'openai';
import type {
  ChatCompletion,
  ChatCompletionCreateParamsNonStreaming,
} from 'openai/resources/chat/completions';

export type LlmTarget = 'scene' | 'openrouter';

function readEnv(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

function createClient(baseURL: string, apiKey: string, withOpenRouterHeaders: boolean): OpenAI {
  return new OpenAI({
    baseURL,
    apiKey,
    defaultHeaders: withOpenRouterHeaders
      ? {
          'HTTP-Referer': 'http://localhost:3000',
          'X-Title': 'world-gen',
        }
      : undefined,
  });
}

function getOpenRouterApiKey(): string {
  const apiKey = readEnv('OPENROUTER_API_KEY');
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not set.');
  }

  return apiKey;
}

function getSceneApiKey(): string {
  return readEnv('VLLM_API_KEY') ?? getOpenRouterApiKey();
}

export function getSceneBaseUrl(): string {
  return readEnv('VLLM_BASE_URL') ?? readEnv('OPENROUTER_BASE_URL') ?? 'https://openrouter.ai/api/v1';
}

export function getOpenRouterBaseUrl(): string {
  return readEnv('OPENROUTER_BASE_URL') ?? 'https://openrouter.ai/api/v1';
}

export function createSceneLlmClient(): OpenAI {
  const baseURL = getSceneBaseUrl();
  return createClient(baseURL, getSceneApiKey(), /openrouter\.ai/i.test(baseURL));
}

export function createOpenRouterClient(): OpenAI {
  const baseURL = getOpenRouterBaseUrl();
  return createClient(baseURL, getOpenRouterApiKey(), true);
}

export function resolveSceneModel(...candidates: Array<string | undefined>): string {
  const vllmModel = readEnv('VLLM_MODEL');
  if (vllmModel) {
    return vllmModel;
  }

  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value) {
      return value;
    }
  }

  return 'meta-llama/llama-3.3-70b-instruct:free';
}

export function resolveOpenRouterModel(...candidates: Array<string | undefined>): string {
  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value) {
      return value;
    }
  }

  return 'meta-llama/llama-3.3-70b-instruct:free';
}

function truncateForLog(value: string, maxChars: number): string {
  if (value.length <= maxChars) {
    return value;
  }

  return `${value.slice(0, maxChars)}\n... [truncated ${value.length - maxChars} chars]`;
}

function getLogMaxChars(): number {
  const parsed = Number(process.env.VLLM_LOG_MAX_CHARS ?? '4000');
  return Number.isFinite(parsed) ? parsed : 4000;
}

function shouldLogModelIo(target: LlmTarget): boolean {
  if (target !== 'scene') {
    return false;
  }

  const value = process.env.VLLM_LOG_MODEL_IO?.trim().toLowerCase();
  if (!value) {
    return true;
  }

  return value !== '0' && value !== 'false';
}

function getBaseUrlForTarget(target: LlmTarget): string {
  return target === 'scene' ? getSceneBaseUrl() : getOpenRouterBaseUrl();
}

function createClientForTarget(target: LlmTarget): OpenAI {
  return target === 'scene' ? createSceneLlmClient() : createOpenRouterClient();
}

export async function createLoggedChatCompletion(
  target: LlmTarget,
  label: string,
  payload: ChatCompletionCreateParamsNonStreaming
): Promise<ChatCompletion> {
  const client = createClientForTarget(target);

  if (shouldLogModelIo(target)) {
    console.info(`[web-llm] request:${label}`, {
      baseUrl: getBaseUrlForTarget(target),
      payload: truncateForLog(JSON.stringify(payload, null, 2), getLogMaxChars()),
    });
  }

  try {
    const completion = await client.chat.completions.create(payload);

    if (shouldLogModelIo(target)) {
      const raw = completion.choices[0]?.message?.content ?? '';
      console.info(`[web-llm] response:${label}`, {
        id: completion.id,
        model: completion.model,
        finishReason: completion.choices[0]?.finish_reason ?? null,
        raw: truncateForLog(raw, getLogMaxChars()),
      });
    }

    return completion;
  } catch (error) {
    if (shouldLogModelIo(target)) {
      console.error(`[web-llm] error:${label}`, {
        message: error instanceof Error ? error.message : String(error),
        baseUrl: getBaseUrlForTarget(target),
      });
    }
    throw error;
  }
}
