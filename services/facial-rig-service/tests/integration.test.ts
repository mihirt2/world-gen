import { mkdtemp, readFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import type { FacialRigConfig } from '../src/config.js';
import { createFacialRigServer } from '../src/server.js';
import { writeMockSidecar, mockConvertFbxToGlb } from '../src/conversion/mockAsset.js';

const servers: http.Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => {
            if (error) reject(error);
            else resolve();
          });
        })
    )
  );
});

async function listen(server: http.Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  servers.push(server);
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No address');
  return address.port;
}

async function createSourceAssetServer(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-source-'));
  const fbxPath = path.join(dir, 'source.fbx');
  const glbPath = path.join(dir, 'source.glb');
  await writeMockSidecar(fbxPath, ['jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthSmileLeft', 'mouthSmileRight']);
  await mockConvertFbxToGlb(`${fbxPath}.mock.json`, glbPath);
  const payload = await readFile(glbPath);

  const sourceServer = http.createServer((_, res) => {
    res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
    res.end(payload);
  });
  const port = await listen(sourceServer);
  return `http://127.0.0.1:${port}/source.glb`;
}

function createConfig(baseDir: string): FacialRigConfig {
  return {
    port: 8083,
    outputDir: path.join(baseDir, 'outputs'),
    tempDir: path.join(baseDir, 'temp'),
    publicBaseUrl: 'http://127.0.0.1:8083',
    workerMode: 'mock',
    workerTimeoutMs: 1000,
    mockWorkerOutcome: 'full_facial_rig',
    maxDownloadRetries: 1,
    maxUploadRetries: 1,
    requestTimeoutMs: 5000,
  };
}

test('facial-rig integration handles the happy path', async () => {
    const baseDir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-int-'));
    const glbUrl = await createSourceAssetServer();
    const server = createFacialRigServer(createConfig(baseDir));
    const port = await listen(server);

    const response = await fetch(`http://127.0.0.1:${port}/facial-rig`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        glbUrl,
        previewUrl: 'https://example.com/preview.png',
        requestId: 'custom_character_1',
        displayName: 'Example Character',
        contentSummary: 'summary',
        systemPrompt: 'prompt',
        animationPlan: ['idle breathing'],
        requiredMorphTargets: ['jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthSmileLeft', 'mouthSmileRight'],
      }),
    });

    const payload = (await response.json()) as { riggedGlbUrl?: string; notes: string[] };
    assert.equal(response.status, 200);
    assert.match(payload.riggedGlbUrl ?? '', /\/outputs\//);
    assert.ok(payload.notes.length > 0);
  });

test('facial-rig integration returns jaw fallback output', async () => {
    const baseDir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-int-'));
    const glbUrl = await createSourceAssetServer();
    const config = createConfig(baseDir);
    config.mockWorkerOutcome = 'jaw_only_fallback';
    const server = createFacialRigServer(config);
    const port = await listen(server);

    const response = await fetch(`http://127.0.0.1:${port}/facial-rig`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        glbUrl,
        requestId: 'custom_character_1',
        displayName: 'Example Character',
        contentSummary: 'summary',
        systemPrompt: 'prompt',
        animationPlan: ['idle breathing'],
        requiredMorphTargets: ['jawOpen'],
      }),
    });

    const payload = (await response.json()) as { riggedGlbUrl?: string; notes: string[] };
    assert.equal(response.status, 200);
    assert.ok(payload.riggedGlbUrl);
    assert.match(payload.notes.join(' '), /jaw-only fallback/i);
  });

test('facial-rig integration returns failure notes when rigging fails', async () => {
    const baseDir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-int-'));
    const glbUrl = await createSourceAssetServer();
    const config = createConfig(baseDir);
    config.mockWorkerOutcome = 'failure';
    const server = createFacialRigServer(config);
    const port = await listen(server);

    const response = await fetch(`http://127.0.0.1:${port}/facial-rig`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        glbUrl,
        requestId: 'custom_character_1',
        displayName: 'Example Character',
        contentSummary: 'summary',
        systemPrompt: 'prompt',
        animationPlan: ['idle breathing'],
        requiredMorphTargets: ['jawOpen'],
      }),
    });

    const payload = (await response.json()) as { riggedGlbUrl?: string; notes: string[] };
    assert.equal(response.status, 200);
    assert.equal(payload.riggedGlbUrl, undefined);
    assert.match(payload.notes.join(' '), /unsupported|no useful speech rig/i);
  });

test('facial-rig integration rejects malformed request bodies', async () => {
    const baseDir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-int-'));
    const server = createFacialRigServer(createConfig(baseDir));
    const port = await listen(server);

    const response = await fetch(`http://127.0.0.1:${port}/facial-rig`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'bad' }),
    });

    assert.equal(response.status, 400);
  });

test('facial-rig integration handles inaccessible glbUrl', async () => {
    const baseDir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-int-'));
    const server = createFacialRigServer(createConfig(baseDir));
    const port = await listen(server);

    const response = await fetch(`http://127.0.0.1:${port}/facial-rig`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        glbUrl: 'http://127.0.0.1:9/missing.glb',
        requestId: 'custom_character_1',
        displayName: 'Example Character',
        contentSummary: 'summary',
        systemPrompt: 'prompt',
        animationPlan: ['idle breathing'],
        requiredMorphTargets: ['jawOpen'],
      }),
    });

    const payload = (await response.json()) as { riggedGlbUrl?: string; notes: string[] };
    assert.equal(response.status, 200);
    assert.equal(payload.riggedGlbUrl, undefined);
    assert.ok(payload.notes.length > 0);
  });
