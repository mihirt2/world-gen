import type { FacialRigConfig } from '../config.js';
import type { CommandRunner } from '../types.js';
import type { CharacterCreatorWorker } from './types.js';
import { DesktopCharacterCreatorWorker } from './desktopWorker.js';
import { MockCharacterCreatorWorker } from './mockWorker.js';

export function createCharacterCreatorWorker(
  config: FacialRigConfig,
  runner: CommandRunner
): CharacterCreatorWorker {
  if (config.workerMode === 'desktop') {
    return new DesktopCharacterCreatorWorker(config, runner);
  }
  return new MockCharacterCreatorWorker(config);
}
