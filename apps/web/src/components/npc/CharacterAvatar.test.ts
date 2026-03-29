import { describe, expect, it } from 'vitest';
import { applyBlendshapeWeightsToMesh } from '@/lib/character/avatarRuntime';

describe('applyBlendshapeWeightsToMesh', () => {
  it('supports direct morphTarget indices and named morph targets', () => {
    const influences = [0, 0, 0];

    applyBlendshapeWeightsToMesh(
      influences,
      { viseme_aa: 1, viseme_O: 2 },
      {
        morphTarget0: 0.25,
        viseme_aa: 0.75,
        morphTarget99: 1,
      }
    );

    expect(influences).toEqual([0.25, 0.75, 0]);
  });
});
