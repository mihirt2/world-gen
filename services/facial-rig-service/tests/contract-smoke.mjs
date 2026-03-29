import assert from 'node:assert/strict';
import { createMockFacialRigServer } from '../scripts/mock-facial-rig-service.mjs';

const port = Number(process.env.FACIAL_RIG_TEST_PORT || 8083);
const baseUrl = `http://127.0.0.1:${port}`;

async function waitForHealthcheck(timeoutMs = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) {
        return;
      }
    } catch {
      // Retry until timeout.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Healthcheck timed out for ${baseUrl}`);
}

async function main() {
  const server = createMockFacialRigServer();

  try {
    await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
    console.log(`[facial-rig-service:test] mock server listening on ${baseUrl}`);
    await waitForHealthcheck();

    const response = await fetch(`${baseUrl}/facial-rig`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        glbUrl: 'https://example.com/generated/avatar.glb',
        previewUrl: 'https://example.com/generated/avatar.png',
        requestId: 'custom_character_1',
        displayName: 'Captain Mira',
        contentSummary: 'A calm sci-fi captain.',
        systemPrompt: 'Stay in character as a calm sci-fi captain.',
        animationPlan: ['idle breathing', 'walk cycle'],
        requiredMorphTargets: ['jawOpen', 'mouthFunnel', 'mouthPucker'],
      }),
    });

    assert.equal(response.status, 200, 'Expected POST /facial-rig to succeed');
    const payload = await response.json();

    assert.equal(typeof payload.riggedGlbUrl, 'string');
    assert.ok(payload.riggedGlbUrl.includes('facialRig=custom_character_1'));
    assert.ok(Array.isArray(payload.notes));
    assert.ok(payload.notes.length > 0, 'Expected notes explaining the rigging result');

    // Proposed future-safe metadata fields. The app does not consume these yet,
    // but the service contract should expose them.
    assert.equal(payload.facialRigId, 'face_rig_standard_52bs');
    assert.equal(payload.speechDriveMode, 'morph_targets');
    assert.deepEqual(payload.supportedVisemeNames, ['jawOpen', 'mouthFunnel', 'mouthPucker']);

    const badResponse = await fetch(`${baseUrl}/facial-rig`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'missing_glb' }),
    });

    assert.equal(badResponse.status, 400, 'Expected invalid input to fail fast');
    const badPayload = await badResponse.json();
    assert.match(String(badPayload.error || ''), /glbUrl is required/i);

    console.log('[facial-rig-service:test] contract smoke passed');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error('[facial-rig-service:test] contract smoke failed');
  console.error(error);
  process.exitCode = 1;
});
