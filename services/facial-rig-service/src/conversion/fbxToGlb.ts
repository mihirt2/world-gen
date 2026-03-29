import type { AvailableConversionTools, ConversionPlan, ConversionRequest } from './contracts';
import { buildBlenderFbxToGlbScript } from './blenderScripts';
import { assertFileExtension } from './pathUtils';

export function createFbxToGlbPlan(
  request: ConversionRequest,
  tools: AvailableConversionTools
): ConversionPlan {
  assertFileExtension(request.inputPath, '.fbx');
  assertFileExtension(request.outputPath, '.glb');

  if (tools.fbx2gltf) {
    return {
      direction: 'fbx-to-glb',
      adapter: 'fbx2gltf',
      inputPath: request.inputPath,
      outputPath: request.outputPath,
      notes: [
        'FBX2glTF is preferred for FBX->GLB because it directly targets glTF output without opening Blender.',
        'glTF Transform can be chained afterward for optimization, but it is not the core format-conversion step.',
      ],
      steps: [
        {
          command: tools.fbx2gltf.command,
          args: ['--binary', '--input', request.inputPath, '--output', request.outputPath],
          cwd: request.workspaceDir,
          notes: ['Converts the FBX output of the facial-rig tool back into runtime GLB.'],
        },
      ],
    };
  }

  if (tools.blender) {
    return {
      direction: 'fbx-to-glb',
      adapter: 'blender',
      inputPath: request.inputPath,
      outputPath: request.outputPath,
      notes: [
        'FBX2glTF was not available, so the wrapper falls back to Blender import/export.',
        'This path is slower but viable for a local facial-rig service.',
      ],
      steps: [
        {
          command: tools.blender.command,
          args: ['--background', '--python-expr', buildBlenderFbxToGlbScript(request.inputPath, request.outputPath)],
          cwd: request.workspaceDir,
          notes: ['Imports FBX into Blender and re-exports it as GLB.'],
          scriptSource: buildBlenderFbxToGlbScript(request.inputPath, request.outputPath),
        },
      ],
    };
  }

  throw new Error(
    'FBX->GLB conversion requires FBX2glTF or Blender. No compatible converter was provided.'
  );
}
