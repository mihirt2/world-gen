import { once } from 'node:events';

import { afterEach, describe, expect, it } from 'vitest';

import { createAppServer } from '../src/server.js';

const servers: Array<import('node:http').Server> = [];

afterEach(async () => {
  while (servers.length > 0) {
    const server = servers.pop();
    if (server) {
      server.close();
      await once(server, 'close');
    }
  }
});

async function startServer() {
  process.env.VLLM_FEEDBACK_MODE = 'mock';
  const server = createAppServer();
  server.listen(0);
  await once(server, 'listening');
  servers.push(server);
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Could not determine test server address');
  }
  return `http://127.0.0.1:${address.port}`;
}

describe('vllm feedback service', () => {
  it('serves health', async () => {
    const baseUrl = await startServer();
    const response = await fetch(`${baseUrl}/health`);
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.ok).toBe(true);
  });

  it('returns structured feedback in mock mode', async () => {
    const baseUrl = await startServer();
    const response = await fetch(`${baseUrl}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        promptType: 'environment',
        prompt: 'A rainy cyberpunk alley with holographic signs',
      }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.summary).toBeTruthy();
    expect(Array.isArray(payload.suggestions)).toBe(true);
    expect(typeof payload.qualityScore).toBe('number');
  });

  it('streams feedback events', async () => {
    const baseUrl = await startServer();
    const response = await fetch(`${baseUrl}/feedback/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        promptType: 'character',
        prompt: 'A suspicious wizard with a silver cane',
      }),
    });

    const text = await response.text();
    expect(response.status).toBe(200);
    expect(text).toContain('"type":"status"');
    expect(text).toContain('"type":"complete"');
  });

  it('rejects malformed requests', async () => {
    const baseUrl = await startServer();
    const response = await fetch(`${baseUrl}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        promptType: 'environment',
        prompt: '',
      }),
    });

    expect(response.status).toBe(400);
  });
});
