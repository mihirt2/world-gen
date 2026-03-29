import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  applyBlendshapeWeightsToMesh,
  applyJawBoneFallback,
  hasSpeechMorphTargets,
  normalizeAvatarHeight,
  resolveSpeechAmplitude,
  resetJawBoneFallback,
} from './avatarRuntime';

describe('applyBlendshapeWeightsToMesh', () => {
  it('applies direct morph target indices', () => {
    const influences = [0, 0, 0];

    applyBlendshapeWeightsToMesh(influences, undefined, {
      morphTarget1: 0.6,
      morphTarget2: 0.25,
    });

    expect(influences).toEqual([0, 0.6, 0.25]);
  });

  it('applies named morph targets through the mesh dictionary', () => {
    const influences = [0, 0, 0];

    applyBlendshapeWeightsToMesh(
      influences,
      { jawOpen: 2, mouthSmileLeft: 0 },
      { jawOpen: 0.8, mouthSmileLeft: 0.35, missingShape: 1 }
    );

    expect(influences).toEqual([0.35, 0, 0.8]);
  });

  it('matches morph target names case-insensitively and without punctuation', () => {
    const influences = [0, 0, 0];

    applyBlendshapeWeightsToMesh(
      influences,
      { Jaw_Open: 1, visemePP: 2 },
      { jawOpen: 0.4, viseme_PP: 0.9 }
    );

    expect(influences).toEqual([0, 0.4, 0.9]);
  });

  it('clears previously applied blendshapes before applying the next frame', () => {
    const influences = [0, 0, 0, 0];

    const previousIndices = applyBlendshapeWeightsToMesh(
      influences,
      { jawOpen: 2, mouthSmileLeft: 0 },
      { jawOpen: 0.8, morphTarget3: 0.5 }
    );

    expect(previousIndices).toEqual([2, 3]);
    expect(influences).toEqual([0, 0, 0.8, 0.5]);

    const nextIndices = applyBlendshapeWeightsToMesh(
      influences,
      { jawOpen: 2, mouthSmileLeft: 0 },
      { mouthSmileLeft: 0.35 },
      previousIndices
    );

    expect(nextIndices).toEqual([0]);
    expect(influences).toEqual([0.35, 0, 0, 0]);
  });
});

describe('hasSpeechMorphTargets', () => {
  it('detects jaw and viseme style morph target names', () => {
    expect(
      hasSpeechMorphTargets({
        browInnerUp: 0,
        jawOpen: 1,
      })
    ).toBe(true);
    expect(
      hasSpeechMorphTargets({
        viseme_PP: 0,
      })
    ).toBe(true);
  });

  it('returns false when no speech-related morph target names exist', () => {
    expect(
      hasSpeechMorphTargets({
        browInnerUp: 0,
        cheekPuff: 1,
      })
    ).toBe(false);
  });
});

describe('resolveSpeechAmplitude', () => {
  it('uses the highest speech-related blendshape weight while speaking', () => {
    expect(
      resolveSpeechAmplitude(
        {
          jawOpen: 0.25,
          mouthFunnel: 0.8,
          browInnerUp: 1,
        },
        true
      )
    ).toBe(0.8);
  });

  it('falls back to a modest open-mouth amplitude when speaking without speech weights', () => {
    expect(resolveSpeechAmplitude({}, true)).toBe(0.35);
    expect(resolveSpeechAmplitude({ browInnerUp: 1 }, true)).toBe(0.35);
  });

  it('returns zero while not speaking', () => {
    expect(resolveSpeechAmplitude({ jawOpen: 1 }, false)).toBe(0);
  });
});

describe('jaw fallback helpers', () => {
  it('opens and closes the jaw toward a base rotation', () => {
    const jaw = new THREE.Bone();
    jaw.rotation.x = 0;

    applyJawBoneFallback(jaw, 0, 1, 1 / 60);
    expect(jaw.rotation.x).toBeGreaterThan(0);

    const openedRotation = jaw.rotation.x;
    resetJawBoneFallback(jaw, 0, 1 / 60);
    expect(jaw.rotation.x).toBeLessThan(openedRotation);
  });
});

describe('normalizeAvatarHeight', () => {
  it('rescales and grounds a generated avatar scene', () => {
    const root = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1, 2, 1),
      new THREE.MeshBasicMaterial()
    );
    body.position.y = 1;
    root.add(body);

    const result = normalizeAvatarHeight(root, 1.78);
    const box = new THREE.Box3().setFromObject(root);

    expect(result).not.toBeNull();
    expect(result?.measuredHeight).toBeCloseTo(2, 5);
    expect(box.min.y).toBeCloseTo(0, 5);
    expect(box.getSize(new THREE.Vector3()).y).toBeCloseTo(1.78, 2);
  });
});
