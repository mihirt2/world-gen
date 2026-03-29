import { mkdtemp, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createFacialRigServer } from '../src/server.js';
import type { FacialRigConfig } from '../src/config.js';
import { writeMockSidecar, mockConvertFbxToGlb } from '../src/conversion/mockAsset.js';

async function createSourceServer(): Promise<{ server: http.Server; glbUrl: string }> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-e2e-source-'));
  const fbxPath = path.join(dir, 'source.fbx');
  const glbPath = path.join(dir, 'source.glb');
  await writeMockSidecar(fbxPath, ['jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthSmileLeft', 'mouthSmileRight']);
  await mockConvertFbxToGlb(`${fbxPath}.mock.json`, glbPath);
  const payload = await readFile(glbPath);

  const server = http.createServer((_, res) => {
    res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
    res.end(payload);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No address');
  return {
    server,
    glbUrl: `http://127.0.0.1:${address.port}/source.glb`,
  };
}

async function main() {
  const baseDir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-e2e-'));
  const config: FacialRigConfig = {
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

  const { server: sourceServer, glbUrl } = await createSourceServer();
  const service = createFacialRigServer(config);

  await new Promise<void>((resolve) => service.listen(config.port, '127.0.0.1', () => resolve()));

  try {
    const response = await fetch(`http://127.0.0.1:${config.port}/facial-rig`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        glbUrl,
        requestId: 'custom_character_1',
        displayName: 'Example Character',
        contentSummary: 'summary',
        systemPrompt: 'prompt',
        animationPlan: ['idle breathing'],
        requiredMorphTargets: ['jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthSmileLeft', 'mouthSmileRight'],
      }),
    });

    const payload = await response.json();
    console.log(JSON.stringify(payload, null, 2));
  } finally {
    service.close();
    sourceServer.close();
  }
}

void main();
