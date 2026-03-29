import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';

const {
  loadConfig,
} = await import('../dist/src/config.js');
const {
  validateFacialRigRequest,
} = await import('../dist/src/api/validation.js');
const {
  buildDeterministicPaths,
} = await import('../dist/src/paths.js');
const {
  withRetries,
} = await import('../dist/src/retry.js');
const {
  writeMockSidecar,
  mockConvertFbxToGlb,
} = await import('../dist/src/conversion/mockAsset.js');
const {
  inspectMorphTargets,
} = await import('../dist/src/morph/inspect.js');
const {
  normalizeMorphTargets,
} = await import('../dist/src/morph/normalize.js');
const {
  classifyMorphRig,
} = await import('../dist/src/morph/classify.js');
const {
  createFacialRigServer,
} = await import('../dist/src/server.js');

const failures = [];
const servers = [];

async function runCase(name, fn) {
  try {
    await fn();
    console.log(`[facial-rig-service:test] PASS ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.error(`[facial-rig-service:test] FAIL ${name}`);
    console.error(error);
  }
}

async function closeServers() {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise((resolve) => {
          server.close(() => resolve());
        })
    )
  );
}

async function listen(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  servers.push(server);
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('No server address');
  }
  return address.port;
}

async function createSourceAssetServer() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-source-'));
  const fbxPath = path.join(dir, 'source.fbx');
  const glbPath = path.join(dir, 'source.glb');
  await writeFile(fbxPath, 'mock-fbx', 'utf8');
  await writeMockSidecar(fbxPath, ['jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthSmileLeft', 'mouthSmileRight']);
  await mockConvertFbxToGlb(`${fbxPath}.mock.json`, glbPath);
  const payload = await readFile(glbPath);

  const server = http.createServer((_, res) => {
    res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
    res.end(payload);
  });
  const port = await listen(server);
  return `http://127.0.0.1:${port}/source.glb`;
}

function createConfig(baseDir) {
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

await runCase('config defaults', async () => {
  const config = loadConfig({});
  assert.equal(config.port, 8083);
  assert.equal(config.workerMode, 'mock');
});

await runCase('request validation', async () => {
  const request = validateFacialRigRequest({
    glbUrl: 'https://example.com/avatar.glb',
    requestId: 'custom_character_1',
    displayName: 'Example Character',
    contentSummary: 'summary',
    systemPrompt: 'prompt',
    animationPlan: ['idle'],
    requiredMorphTargets: ['jawOpen'],
  });
  assert.equal(request.requestId, 'custom_character_1');
});

await runCase('deterministic paths', async () => {
  const a = buildDeterministicPaths('/out', '/tmp', 'custom_character_1', 'https://example.com/a.glb');
  const b = buildDeterministicPaths('/out', '/tmp', 'custom_character_1', 'https://example.com/a.glb');
  assert.equal(a.jobId, b.jobId);
});

await runCase('retry helper', async () => {
  let attempts = 0;
  const result = await withRetries(async () => {
    attempts += 1;
    if (attempts < 2) throw new Error('retry');
    return 'ok';
  }, 2);
  assert.equal(result, 'ok');
  assert.equal(attempts, 2);
});

await runCase('morph inspection and normalization', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-morph-'));
  const fbxPath = path.join(dir, 'out.fbx');
  const glbPath = path.join(dir, 'out.glb');
  await writeFile(fbxPath, 'mock-fbx', 'utf8');
  await writeMockSidecar(fbxPath, ['Mouth_Merged']);
  await mockConvertFbxToGlb(`${fbxPath}.mock.json`, glbPath);
  const inspection = await inspectMorphTargets(glbPath);
  const analysis = normalizeMorphTargets(inspection.discoveredMorphTargets, ['jawOpen']);
  const classification = classifyMorphRig(analysis);
  assert.deepEqual(inspection.discoveredMorphTargets, ['Mouth_Merged']);
  assert.equal(classification.tier, 'jaw_only_fallback');
});

await runCase('HTTP happy path', async () => {
  const baseDir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-http-'));
  const glbUrl = await createSourceAssetServer();
  const server = createFacialRigServer(createConfig(baseDir));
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
      requiredMorphTargets: ['jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthSmileLeft', 'mouthSmileRight'],
    }),
  });

  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.match(String(payload.riggedGlbUrl || ''), /\/outputs\//);
  assert.ok(Array.isArray(payload.notes));
  assert.ok(payload.notes.length > 0);
});

await runCase('HTTP failure path returns notes without riggedGlbUrl', async () => {
  const baseDir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-http-'));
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

  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.riggedGlbUrl, undefined);
  assert.ok(payload.notes.length > 0);
});

await runCase('HTTP malformed request returns 400', async () => {
  const baseDir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-http-'));
  const server = createFacialRigServer(createConfig(baseDir));
  const port = await listen(server);
  const response = await fetch(`http://127.0.0.1:${port}/facial-rig`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: 'missing' }),
  });
  assert.equal(response.status, 400);
});

await closeServers();

if (failures.length > 0) {
  process.exitCode = 1;
}
