import { createHash } from 'node:crypto';
import path from 'node:path';
import type { DeterministicPaths } from './types.js';

function safeSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function buildDeterministicPaths(
  outputDir: string,
  tempDir: string,
  requestId: string,
  glbUrl: string
): DeterministicPaths {
  const digest = createHash('sha256').update(`${requestId}|${glbUrl}`).digest('hex').slice(0, 12);
  const jobId = `${safeSlug(requestId) || 'character'}-${digest}`;
  const jobDir = path.join(outputDir, jobId);
  const tempJobDir = path.join(tempDir, jobId);

  return {
    jobId,
    jobDir,
    tempJobDir,
    downloadGlbPath: path.join(tempJobDir, 'source.glb'),
    conversionInputFbxPath: path.join(tempJobDir, 'source.fbx'),
    workerOutputFbxPath: path.join(tempJobDir, 'facial-rigged.fbx'),
    convertedGlbPath: path.join(tempJobDir, 'facial-rigged.glb'),
    finalGlbPath: path.join(jobDir, 'facial-rigged.glb'),
  };
}
