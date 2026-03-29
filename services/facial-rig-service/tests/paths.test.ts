import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDeterministicPaths } from '../src/paths.js';

test('buildDeterministicPaths is deterministic', () => {
  const a = buildDeterministicPaths('/out', '/tmp', 'custom_character_1', 'https://example.com/a.glb');
  const b = buildDeterministicPaths('/out', '/tmp', 'custom_character_1', 'https://example.com/a.glb');
  assert.equal(a.jobId, b.jobId);
  assert.match(a.finalGlbPath, new RegExp(a.jobId.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')));
});
