import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MockWorkerOutcome, WorkerMode } from './types.js';

export interface FacialRigConfig {
  port: number;
  outputDir: string;
  tempDir: string;
  publicBaseUrl: string;
  workerMode: WorkerMode;
  workerTimeoutMs: number;
  blenderBin?: string;
  fbx2gltfBin?: string;
  gltfTransformBin?: string;
  mockWorkerOutcome: MockWorkerOutcome;
  maxDownloadRetries: number;
  maxUploadRetries: number;
  requestTimeoutMs: number;
  desktopWorkerCommand?: string;
}

function requirePositiveInteger(raw: string | undefined, fallback: number): number {
  const parsed = raw ? Number(raw) : fallback;
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Expected a positive integer, received "${raw ?? ''}"`);
  }
  return Math.floor(parsed);
}

function resolveDefaultBaseDir(...segments: string[]): string {
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(moduleDir, '..', ...segments);
}

function parseWorkerMode(raw: string | undefined): WorkerMode {
  return raw === 'desktop' ? 'desktop' : 'mock';
}

function parseMockOutcome(raw: string | undefined): MockWorkerOutcome {
  if (raw === 'jaw_only_fallback' || raw === 'failure' || raw === 'full_facial_rig') {
    return raw;
  }
  return 'full_facial_rig';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): FacialRigConfig {
  const port = requirePositiveInteger(env.FACIAL_RIG_PORT ?? env.PORT, 8083);
  const outputDir = path.resolve(
    env.FACIAL_RIG_OUTPUT_DIR ?? resolveDefaultBaseDir('outputs')
  );
  const tempDir = path.resolve(
    env.FACIAL_RIG_TEMP_DIR ?? resolveDefaultBaseDir('.tmp')
  );
  const publicBaseUrl =
    env.FACIAL_RIG_PUBLIC_BASE_URL?.replace(/\/+$/, '') ?? `http://127.0.0.1:${port}`;

  return {
    port,
    outputDir,
    tempDir,
    publicBaseUrl,
    workerMode: parseWorkerMode(env.CC_WORKER_MODE),
    workerTimeoutMs: requirePositiveInteger(env.CC_WORKER_TIMEOUT_MS, 120000),
    blenderBin: env.BLENDER_BIN,
    fbx2gltfBin: env.FBX2GLTF_BIN,
    gltfTransformBin: env.GLTF_TRANSFORM_BIN,
    mockWorkerOutcome: parseMockOutcome(env.CC_WORKER_MOCK_OUTCOME),
    maxDownloadRetries: requirePositiveInteger(env.FACIAL_RIG_MAX_DOWNLOAD_RETRIES, 2),
    maxUploadRetries: requirePositiveInteger(env.FACIAL_RIG_MAX_UPLOAD_RETRIES, 2),
    requestTimeoutMs: requirePositiveInteger(env.FACIAL_RIG_REQUEST_TIMEOUT_MS, 30000),
    desktopWorkerCommand: env.CC_DESKTOP_WORKER_COMMAND,
  };
}
