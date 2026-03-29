import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createDesktopFacialRigWorker,
  createFacialRigWorker,
  createMockFacialRigWorker,
  FACIAL_RIG_MOCK_OUTCOMES,
  FACIAL_RIG_RESULT_STATUS,
  FACIAL_RIG_WORKER_MODES,
} from '../src/worker/index.mjs';

const SAMPLE_JOB = Object.freeze({
  requestId: 'custom_character_1',
  glbUrl: 'https://example.com/generated.glb',
  previewUrl: 'https://example.com/preview.png',
  displayName: 'Example Character',
  requiredMorphTargets: ['jawOpen', 'mouthFunnel', 'mouthPucker'],
});

test('mock worker returns a full facial rig by default', async () => {
  const worker = createMockFacialRigWorker();
  const result = await worker.process(SAMPLE_JOB);

  assert.equal(result.mode, FACIAL_RIG_WORKER_MODES.MOCK);
  assert.equal(result.status, FACIAL_RIG_RESULT_STATUS.COMPLETED);
  assert.equal(result.outcome, FACIAL_RIG_MOCK_OUTCOMES.FULL_FACIAL_RIG);
  assert.equal(result.speechRig.morphTargets, true);
  assert.equal(result.speechRig.jawFallback, true);
  assert.match(result.riggedGlbUrl, /^mock:\/\/facial-rig\//);
});

test('mock worker supports jaw-only fallback outcomes', async () => {
  const worker = createMockFacialRigWorker({
    outcomeResolver: () => FACIAL_RIG_MOCK_OUTCOMES.JAW_ONLY_FALLBACK,
  });
  const result = await worker.process(SAMPLE_JOB);

  assert.equal(result.status, FACIAL_RIG_RESULT_STATUS.FALLBACK);
  assert.equal(result.outcome, FACIAL_RIG_MOCK_OUTCOMES.JAW_ONLY_FALLBACK);
  assert.equal(result.speechRig.morphTargets, false);
  assert.equal(result.speechRig.jawFallback, true);
});

test('mock worker supports explicit failure outcomes', async () => {
  const worker = createMockFacialRigWorker({
    defaultOutcome: FACIAL_RIG_MOCK_OUTCOMES.FAILURE,
  });
  const result = await worker.process(SAMPLE_JOB);

  assert.equal(result.status, FACIAL_RIG_RESULT_STATUS.FAILED);
  assert.equal(result.outcome, FACIAL_RIG_MOCK_OUTCOMES.FAILURE);
  assert.equal(result.errorCode, 'mock_failure');
  assert.equal(result.riggedGlbUrl, undefined);
});

test('desktop worker returns a clear boundary failure without an adapter', async () => {
  const worker = createDesktopFacialRigWorker();
  const result = await worker.process(SAMPLE_JOB);

  assert.equal(result.mode, FACIAL_RIG_WORKER_MODES.DESKTOP);
  assert.equal(result.status, FACIAL_RIG_RESULT_STATUS.FAILED);
  assert.equal(result.errorCode, 'desktop_adapter_required');
});

test('desktop worker delegates to the supplied adapter', async () => {
  let called = false;
  const worker = createDesktopFacialRigWorker({
    adapter: {
      name: 'desktop-facial-rig-adapter',
      async process(job) {
        called = true;
        assert.equal(job.requestId, SAMPLE_JOB.requestId);
        return {
          requestId: job.requestId,
          status: FACIAL_RIG_RESULT_STATUS.COMPLETED,
          outcome: FACIAL_RIG_MOCK_OUTCOMES.FULL_FACIAL_RIG,
          riggedGlbUrl: 'file:///tmp/facial-rigged.glb',
          notes: ['Desktop adapter completed facial rigging.'],
          speechRig: {
            morphTargets: true,
            jawFallback: true,
          },
        };
      },
    },
  });

  const result = await worker.process(SAMPLE_JOB);

  assert.equal(called, true);
  assert.equal(result.mode, FACIAL_RIG_WORKER_MODES.DESKTOP);
  assert.equal(result.adapterName, 'desktop-facial-rig-adapter');
  assert.equal(result.status, FACIAL_RIG_RESULT_STATUS.COMPLETED);
});

test('factory chooses mock mode by default and desktop mode when requested', async () => {
  const mockWorker = createFacialRigWorker();
  const desktopWorker = createFacialRigWorker({
    mode: FACIAL_RIG_WORKER_MODES.DESKTOP,
  });

  const mockResult = await mockWorker.process(SAMPLE_JOB);
  const desktopResult = await desktopWorker.process(SAMPLE_JOB);

  assert.equal(mockResult.mode, FACIAL_RIG_WORKER_MODES.MOCK);
  assert.equal(desktopResult.mode, FACIAL_RIG_WORKER_MODES.DESKTOP);
});
