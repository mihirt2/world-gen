import type { AvailableConversionTools, ConversionPlan, ConversionRequest } from './contracts';
import { buildBlenderGlbToFbxScript } from './blenderScripts';
import { assertFileExtension } from './pathUtils';

export function createGlbToFbxPlan(
  request: ConversionRequest,
  tools: AvailableConversionTools
): ConversionPlan {
  assertFileExtension(request.inputPath, '.glb');
  assertFileExtension(request.outputPath, '.fbx');

  if (!tools.blender) {
    throw new Error(
      'GLB->FBX conversion requires Blender. No compatible converter was provided.'
    );
  }

  return {
    direction: 'glb-to-fbx',
    adapter: 'blender',
    inputPath: request.inputPath,
    outputPath: request.outputPath,
    notes: [
      'GLB->FBX is routed through Blender because the repo has no existing glTF-only converter that emits FBX.',
      'glTF Transform can optimize glTF assets but does not replace Blender for FBX export.',
    ],
    steps: [
      {
        command: tools.blender.command,
        args: ['--background', '--python-expr', buildBlenderGlbToFbxScript(request.inputPath, request.outputPath)],
        cwd: request.workspaceDir,
        notes: ['Imports a GLB into Blender and exports it as FBX for downstream rig tooling.'],
        scriptSource: buildBlenderGlbToFbxScript(request.inputPath, request.outputPath),
      },
    ],
  };
}
