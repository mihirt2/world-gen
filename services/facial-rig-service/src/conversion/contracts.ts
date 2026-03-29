export type ConversionDirection = 'glb-to-fbx' | 'fbx-to-glb';

export interface ConversionRequest {
  inputPath: string;
  outputPath: string;
  workspaceDir?: string;
}

export interface ConversionCommandSpec {
  command: string;
  args: string[];
  cwd?: string;
  timeoutMs: number;
}

export interface ConversionPlan {
  direction: ConversionDirection;
  adapter: 'mock' | 'blender' | 'fbx2gltf';
  inputPath: string;
  outputPath: string;
  steps: ConversionCommandSpec[];
  notes: string[];
}
