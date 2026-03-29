import { writeFile } from 'node:fs/promises';
import type { FacialRigConfig } from '../config.js';
import type { CharacterCreatorWorker } from './types.js';
import type {
  CharacterCreatorWorkerInput,
  CharacterCreatorWorkerOutput,
  CommandRunner,
} from '../types.js';

export class DesktopCharacterCreatorWorker implements CharacterCreatorWorker {
  constructor(
    private readonly config: FacialRigConfig,
    private readonly runner: CommandRunner
  ) {}

  async run(job: CharacterCreatorWorkerInput): Promise<CharacterCreatorWorkerOutput> {
    if (!this.config.desktopWorkerCommand) {
      return {
        notes: [
          'Desktop mode requires CC_DESKTOP_WORKER_COMMAND to be set.',
          'No Reallusion Character Creator desktop adapter was available.',
        ],
      };
    }

    await writeFile(
      `${job.outputFbx}.request.json`,
      JSON.stringify(job, null, 2),
      'utf8'
    );

    await this.runner.run({
      command: this.config.desktopWorkerCommand,
      args: [job.inputFbx, job.outputFbx, job.displayName],
      timeoutMs: this.config.workerTimeoutMs,
    });

    return {
      notes: [
        'Desktop Character Creator worker completed.',
        'Inspect the exported morph targets to determine full facial coverage versus jaw fallback.',
      ],
    };
  }
}
