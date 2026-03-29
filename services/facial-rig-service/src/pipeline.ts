import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { FacialRigConfig } from './config.js';
import { buildDeterministicPaths } from './paths.js';
import type { CommandRunner, FacialRigRequest, FacialRigResponse, Logger } from './types.js';
import { downloadFile } from './download.js';
import { persistOutputGlb } from './storage.js';
import { ConversionService } from './conversion/service.js';
import { createCharacterCreatorWorker } from './worker/index.js';
import { inspectMorphTargets } from './morph/inspect.js';
import { normalizeMorphTargets } from './morph/normalize.js';
import { classifyMorphRig } from './morph/classify.js';

export async function processFacialRigRequest(
  request: FacialRigRequest,
  config: FacialRigConfig,
  runner: CommandRunner,
  logger: Logger
): Promise<FacialRigResponse> {
  const paths = buildDeterministicPaths(
    config.outputDir,
    config.tempDir,
    request.requestId,
    request.glbUrl
  );

  await mkdir(paths.tempJobDir, { recursive: true });
  await mkdir(path.dirname(paths.finalGlbPath), { recursive: true });

  const notes: string[] = [];

  try {
    await downloadFile(
      request.glbUrl,
      paths.downloadGlbPath,
      config.maxDownloadRetries,
      config.requestTimeoutMs,
      logger
    );

    const conversionService = new ConversionService(config, runner, logger);
    await conversionService.convertGlbToFbx(paths.downloadGlbPath, paths.conversionInputFbxPath);

    const worker = createCharacterCreatorWorker(config, runner);
    const workerResult = await worker.run({
      inputFbx: paths.conversionInputFbxPath,
      outputFbx: paths.workerOutputFbxPath,
      requiredMorphTargets: request.requiredMorphTargets,
      displayName: request.displayName,
      requestId: request.requestId,
    });
    notes.push(...workerResult.notes);

    await conversionService.convertFbxToGlb(paths.workerOutputFbxPath, paths.convertedGlbPath);

    const inspection = await inspectMorphTargets(paths.convertedGlbPath);
    const normalized = normalizeMorphTargets(
      inspection.discoveredMorphTargets,
      request.requiredMorphTargets
    );
    const classification = classifyMorphRig(normalized);
    notes.push(...classification.notes);

    if (classification.tier === 'failure') {
      return { notes };
    }

    const riggedGlbUrl = await persistOutputGlb(
      paths.convertedGlbPath,
      paths.finalGlbPath,
      config.publicBaseUrl,
      paths.jobId,
      config.maxUploadRetries,
      logger
    );

    return {
      riggedGlbUrl,
      notes,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    notes.push(message);
    return { notes };
  }
}
