import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CanonicalRuntimeMorphTarget } from '../types.js';

interface MockConversionSidecar {
  morphTargets: string[];
}

export async function mockConvertGlbToFbx(inputPath: string, outputPath: string): Promise<void> {
  await mkdir(path.dirname(outputPath), { recursive: true });
  const source = await readFile(inputPath);
  await writeFile(outputPath, source);
}

export async function mockConvertFbxToGlb(
  sidecarPath: string,
  outputPath: string
): Promise<void> {
  await mkdir(path.dirname(outputPath), { recursive: true });
  const sidecar = JSON.parse(await readFile(sidecarPath, 'utf8')) as MockConversionSidecar;
  const inputFbxPath = sidecarPath.replace(/\.mock\.json$/i, '');
  await copyFile(inputFbxPath, outputPath);
  await writeFile(
    `${outputPath}.mock.json`,
    JSON.stringify({ morphTargets: sidecar.morphTargets }, null, 2),
    'utf8'
  );
}

export async function writeMockSidecar(
  outputFbxPath: string,
  morphTargets: CanonicalRuntimeMorphTarget[] | string[]
): Promise<void> {
  const sidecarPath = `${outputFbxPath}.mock.json`;
  await mkdir(path.dirname(sidecarPath), { recursive: true });
  await writeFile(
    sidecarPath,
    JSON.stringify({ morphTargets }, null, 2),
    'utf8'
  );
}
