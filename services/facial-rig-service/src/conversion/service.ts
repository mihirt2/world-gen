import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { CommandRunner, Logger } from '../types.js';
import type { FacialRigConfig } from '../config.js';
import { buildBlenderFbxToGlbScript, buildBlenderGlbToFbxScript } from './blenderScripts.js';
import { mockConvertFbxToGlb, mockConvertGlbToFbx } from './mockAsset.js';

export class ConversionService {
  constructor(
    private readonly config: FacialRigConfig,
    private readonly runner: CommandRunner,
    private readonly logger: Logger
  ) {}

  async convertGlbToFbx(inputPath: string, outputPath: string): Promise<void> {
    await mkdir(path.dirname(outputPath), { recursive: true });

    if (this.config.workerMode === 'mock') {
      await mockConvertGlbToFbx(inputPath, outputPath);
      return;
    }

    if (!this.config.blenderBin) {
      throw new Error('BLENDER_BIN is required for GLB to FBX conversion in desktop mode');
    }

    await this.runner.run({
      command: this.config.blenderBin,
      args: ['--background', '--python-expr', buildBlenderGlbToFbxScript(inputPath, outputPath)],
      timeoutMs: this.config.workerTimeoutMs,
    });
    this.logger.info('converted glb to fbx', { inputPath, outputPath });
  }

  async convertFbxToGlb(inputPath: string, outputPath: string): Promise<void> {
    await mkdir(path.dirname(outputPath), { recursive: true });

    if (this.config.workerMode === 'mock') {
      await mockConvertFbxToGlb(`${inputPath}.mock.json`, outputPath);
      return;
    }

    if (this.config.fbx2gltfBin) {
      await this.runner.run({
        command: this.config.fbx2gltfBin,
        args: ['--binary', '--input', inputPath, '--output', outputPath],
        timeoutMs: this.config.workerTimeoutMs,
      });
      this.logger.info('converted fbx to glb with fbx2gltf', { inputPath, outputPath });
      return;
    }

    if (!this.config.blenderBin) {
      throw new Error('FBX2GLTF_BIN or BLENDER_BIN is required for FBX to GLB conversion in desktop mode');
    }

    await this.runner.run({
      command: this.config.blenderBin,
      args: ['--background', '--python-expr', buildBlenderFbxToGlbScript(inputPath, outputPath)],
      timeoutMs: this.config.workerTimeoutMs,
    });
    this.logger.info('converted fbx to glb with blender', { inputPath, outputPath });
  }
}
