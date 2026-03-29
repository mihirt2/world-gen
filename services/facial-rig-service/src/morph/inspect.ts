import { readFile } from 'node:fs/promises';
import type { MorphInspectionResult } from '../types.js';

function extractTargetNamesFromJson(jsonText: string): string[] {
  const parsed = JSON.parse(jsonText) as {
    meshes?: Array<{
      primitives?: Array<{
        targets?: Array<Record<string, unknown>>;
        extras?: { targetNames?: string[] };
      }>;
    }>;
  };

  const names = new Set<string>();
  for (const mesh of parsed.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      for (const targetName of primitive.extras?.targetNames ?? []) {
        if (typeof targetName === 'string' && targetName.trim()) {
          names.add(targetName.trim());
        }
      }
    }
  }
  return [...names];
}

function extractJsonChunkFromGlb(buffer: Buffer): string {
  const magic = buffer.readUInt32LE(0);
  if (magic !== 0x46546c67) {
    throw new Error('Not a valid GLB file');
  }
  const chunkLength = buffer.readUInt32LE(12);
  return buffer.subarray(20, 20 + chunkLength).toString('utf8').trim();
}

export async function inspectMorphTargets(glbPath: string): Promise<MorphInspectionResult> {
  try {
    const sidecar = JSON.parse(await readFile(`${glbPath}.mock.json`, 'utf8')) as {
      morphTargets?: string[];
    };
    if (Array.isArray(sidecar.morphTargets)) {
      return {
        discoveredMorphTargets: sidecar.morphTargets.filter(
          (target): target is string => typeof target === 'string' && target.trim().length > 0
        ),
      };
    }
  } catch {
    // No mock sidecar present; fall through to real GLB inspection.
  }

  const buffer = await readFile(glbPath);
  const text = buffer.toString('utf8').trim();
  const jsonText = text.startsWith('{') ? text : extractJsonChunkFromGlb(buffer);
  return {
    discoveredMorphTargets: extractTargetNamesFromJson(jsonText),
  };
}
