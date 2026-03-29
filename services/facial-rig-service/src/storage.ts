import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { Logger } from './types.js';
import { withRetries } from './retry.js';

export async function persistOutputGlb(
  sourcePath: string,
  outputPath: string,
  publicBaseUrl: string,
  jobId: string,
  retries: number,
  logger: Logger
): Promise<string> {
  await mkdir(path.dirname(outputPath), { recursive: true });

  await withRetries(async () => {
    logger.info('persisting final glb', { sourcePath, outputPath });
    await copyFile(sourcePath, outputPath);
  }, retries);

  return `${publicBaseUrl}/outputs/${encodeURIComponent(jobId)}/facial-rigged.glb`;
}
