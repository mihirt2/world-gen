import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeMockSidecar, mockConvertFbxToGlb } from '../src/conversion/mockAsset.js';
import { inspectMorphTargets } from '../src/morph/inspect.js';
import { normalizeMorphTargets } from '../src/morph/normalize.js';
import { classifyMorphRig } from '../src/morph/classify.js';

test('morph pipeline maps aliases and classifies jaw fallback', async () => {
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
  assert.ok(analysis.foundCanonicalNames.includes('jawOpen'));
  assert.equal(classification.tier, 'jaw_only_fallback');
});

test('morph pipeline classifies full facial morph coverage', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'facial-rig-morph-'));
  const fbxPath = path.join(dir, 'out.fbx');
  const glbPath = path.join(dir, 'out.glb');
  const morphs = ['jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthSmileLeft', 'mouthSmileRight'];

  await writeFile(fbxPath, 'mock-fbx', 'utf8');
  await writeMockSidecar(fbxPath, morphs);
  await mockConvertFbxToGlb(`${fbxPath}.mock.json`, glbPath);

  const inspection = await inspectMorphTargets(glbPath);
  const analysis = normalizeMorphTargets(inspection.discoveredMorphTargets, morphs);
  const classification = classifyMorphRig(analysis);

  assert.equal(classification.tier, 'full_facial_morphs');
});
