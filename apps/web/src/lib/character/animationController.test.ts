import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { AnimationController } from './animationController';

describe('AnimationController', () => {
  it('uncaches the explicit root object on dispose', () => {
    const root = new THREE.Group();
    const mixer = new THREE.AnimationMixer(root);
    const controller = new AnimationController(mixer, [], root);

    const stopAllActionSpy = vi.spyOn(mixer, 'stopAllAction');
    const uncacheRootSpy = vi.spyOn(mixer, 'uncacheRoot');

    controller.dispose();

    expect(stopAllActionSpy).toHaveBeenCalledTimes(1);
    expect(uncacheRootSpy).toHaveBeenCalledWith(root);
    expect(controller.getCurrentAction()).toBeNull();
  });
});
