import { copyFile } from 'node:fs/promises';
import type { FacialRigConfig } from '../config.js';
import type { CharacterCreatorWorker } from './types.js';
import type {
  CanonicalRuntimeMorphTarget,
  CharacterCreatorWorkerInput,
  CharacterCreatorWorkerOutput,
} from '../types.js';
import { writeMockSidecar } from '../conversion/mockAsset.js';

const FULL_TARGETS: CanonicalRuntimeMorphTarget[] = [
  'jawOpen',
  'mouthFunnel',
  'mouthPucker',
  'mouthSmileLeft',
  'mouthSmileRight',
];

export class MockCharacterCreatorWorker implements CharacterCreatorWorker {
  constructor(private readonly config: FacialRigConfig) {}

  async run(job: CharacterCreatorWorkerInput): Promise<CharacterCreatorWorkerOutput> {
    await copyFile(job.inputFbx, job.outputFbx);

    if (this.config.mockWorkerOutcome === 'failure') {
      await writeMockSidecar(job.outputFbx, []);
      return {
        notes: [
          'Mock worker classified the mesh as unsupported for facial rigging.',
          'No useful speech rig could be produced.',
        ],
        mockOutcome: 'failure',
      };
    }

    if (this.config.mockWorkerOutcome === 'jaw_only_fallback') {
      await writeMockSidecar(job.outputFbx, ['jawOpen']);
      return {
        notes: [
          'Mock worker exported a jaw-only fallback rig.',
          'Mouth Open as Morph fallback was used instead of full facial coverage.',
        ],
        mockOutcome: 'jaw_only_fallback',
      };
    }

    const requested = job.requiredMorphTargets.filter((target) =>
      FULL_TARGETS.includes(target as CanonicalRuntimeMorphTarget)
    );
    await writeMockSidecar(job.outputFbx, requested.length > 0 ? requested : FULL_TARGETS);
    return {
      notes: [
        'Mock worker produced a full facial rig output with speech-ready morph targets.',
      ],
      mockOutcome: 'full_facial_rig',
    };
  }
}
