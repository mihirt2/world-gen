import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';

test('loadConfig uses defaults', () => {
  const config = loadConfig({});
  assert.equal(config.port, 8083);
  assert.equal(config.workerMode, 'mock');
  assert.equal(config.mockWorkerOutcome, 'full_facial_rig');
});

test('loadConfig parses desktop mode and explicit paths', () => {
  const config = loadConfig({
    FACIAL_RIG_PORT: '9090',
    CC_WORKER_MODE: 'desktop',
    FACIAL_RIG_OUTPUT_DIR: './tmp/output',
    FACIAL_RIG_TEMP_DIR: './tmp/temp',
    FACIAL_RIG_PUBLIC_BASE_URL: 'http://localhost:9090/',
    CC_DESKTOP_WORKER_COMMAND: 'cc-worker.exe',
  });

  assert.equal(config.port, 9090);
  assert.equal(config.workerMode, 'desktop');
  assert.equal(config.publicBaseUrl, 'http://localhost:9090');
  assert.equal(config.desktopWorkerCommand, 'cc-worker.exe');
});
