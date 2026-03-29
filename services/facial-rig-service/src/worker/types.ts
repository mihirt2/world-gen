import type { CharacterCreatorWorkerInput, CharacterCreatorWorkerOutput } from '../types.js';

export interface CharacterCreatorWorker {
  run(job: CharacterCreatorWorkerInput): Promise<CharacterCreatorWorkerOutput>;
}
