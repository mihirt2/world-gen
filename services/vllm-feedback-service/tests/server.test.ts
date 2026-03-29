import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

describe('vLLM feedback server', () => {
  const previousEnv = { ...process.env };
  let server: ReturnType<typeof createServer> | null = null;
  let baseUrl = '';

  beforeEach(async () => {
    process.env.VLLM_FEEDBACK_MODE = 'mock';
    process.env.VLLM_MODEL = 'Qwen2.5-VL-72B-Instruct';
    const module = await import('../src/server.js');
    server = module.createAppServer();

    await new Promise<void>((resolve) => {
      server!.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server!.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    process.env = { ...previousEnv };
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((error) => (error ? reject(error) : resolve()));
      });
      server = null;
    }
  });

  it('returns health information', async () => {
    const response = await fetch(`${baseUrl}/health`);
    const payload = (await response.json()) as { ok: boolean; model: string };

    expect(response.status).toBe(200);
    expect(payload.ok).toBe(true);
    expect(payload.model).toBe('Qwen2.5-VL-72B-Instruct');
  });

  it('returns structured feedback for POST /feedback', async () => {
    const response = await fetch(`${baseUrl}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        promptType: 'environment',
        prompt: 'A rainy cyberpunk alley with a strong focal landmark.',
      }),
    });
    const payload = (await response.json()) as { summary?: string; suggestions?: string[] };

    expect(response.status).toBe(200);
    expect(payload.summary).toBeTruthy();
    expect(Array.isArray(payload.suggestions)).toBe(true);
  });

  it('streams SSE events for POST /feedback/stream', async () => {
    const response = await fetch(`${baseUrl}/feedback/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        promptType: 'scene_edit',
        prompt: 'Open a second path without changing the main focal structure.',
      }),
    });
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(text).toContain('"type":"status"');
    expect(text).toContain('"type":"complete"');
  });
});
