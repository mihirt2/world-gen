export type ServiceMode = 'mock' | 'vllm';

export interface ServiceConfig {
  port: number;
  mode: ServiceMode;
  model: string;
  baseUrl: string;
  apiKey: string | null;
  timeoutMs: number;
  logModelIo: boolean;
  logMaxChars: number;
}

export const DEFAULT_MODEL = 'Qwen2.5-VL-72B-Instruct';

export function getConfig(env: NodeJS.ProcessEnv = process.env): ServiceConfig {
  const mode = env.VLLM_FEEDBACK_MODE === 'vllm' ? 'vllm' : 'mock';
  const port = Number(env.PORT ?? env.VLLM_FEEDBACK_PORT ?? '8084');
  const timeoutMs = Number(env.VLLM_TIMEOUT_MS ?? '30000');
  const logModelIo =
    env.VLLM_LOG_MODEL_IO === '0' || env.VLLM_LOG_MODEL_IO === 'false' ? false : true;
  const logMaxChars = Number(env.VLLM_LOG_MAX_CHARS ?? '4000');

  return {
    port: Number.isFinite(port) ? port : 8084,
    mode,
    model: env.VLLM_MODEL?.trim() || DEFAULT_MODEL,
    baseUrl: env.VLLM_BASE_URL?.trim() || 'http://127.0.0.1:8000/v1',
    apiKey: env.VLLM_API_KEY?.trim() || null,
    timeoutMs: Number.isFinite(timeoutMs) ? timeoutMs : 30000,
    logModelIo,
    logMaxChars: Number.isFinite(logMaxChars) ? logMaxChars : 4000,
  };
}
