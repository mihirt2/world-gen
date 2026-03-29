import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ConversionService } from './service.js';
import type { FacialRigConfig } from '../config.js';
import { createLogger } from '../logger.js';

const config: FacialRigConfig = {
  port: 8083,
  outputDir: '/tmp/output',
  tempDir: '/tmp/temp',
  publicBaseUrl: 'http://127.0.0.1:8083',
  workerMode: 'mock',
  workerTimeoutMs: 1000,
  mockWorkerOutcome: 'full_facial_rig',
  maxDownloadRetries: 1,
  maxUploadRetries: 1,
  requestTimeoutMs: 1000,
};

test('ConversionService converts glb to fbx in mock mode', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-conversion-'));
  const inputPath = path.join(dir, 'input.glb');
  const outputPath = path.join(dir, 'output.fbx');
  await writeFile(inputPath, 'glb', 'utf8');

  const service = new ConversionService(config, { run: async () => {} }, createLogger());
  await service.convertGlbToFbx(inputPath, outputPath);

  assert.equal(await readFile(outputPath, 'utf8'), 'glb');
});
