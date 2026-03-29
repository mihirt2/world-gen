export const CANONICAL_RUNTIME_MORPH_TARGETS = [
  'jawOpen',
  'mouthFunnel',
  'mouthPucker',
  'mouthSmileLeft',
  'mouthSmileRight',
] as const;

export type CanonicalRuntimeMorphTarget =
  (typeof CANONICAL_RUNTIME_MORPH_TARGETS)[number];

export interface FacialRigRequest {
  glbUrl: string;
  previewUrl?: string;
  requestId: string;
  displayName: string;
  contentSummary: string;
  systemPrompt: string;
  animationPlan: string[];
  requiredMorphTargets: string[];
}

export interface FacialRigResponse {
  riggedGlbUrl?: string;
  notes: string[];
}

export type WorkerMode = 'mock' | 'desktop';
export type MockWorkerOutcome = 'full_facial_rig' | 'jaw_only_fallback' | 'failure';
export type MorphRigTier = 'full_facial_morphs' | 'jaw_only_fallback' | 'failure';

export interface CharacterCreatorWorkerInput {
  inputFbx: string;
  outputFbx: string;
  requiredMorphTargets: string[];
  displayName: string;
  requestId: string;
}

export interface CharacterCreatorWorkerOutput {
  notes: string[];
  mockOutcome?: MockWorkerOutcome;
}

export interface MorphInspectionResult {
  discoveredMorphTargets: string[];
}

export interface NormalizedMorphTargetRecord {
  canonicalName: CanonicalRuntimeMorphTarget;
  sourceName?: string;
  strategy: 'direct' | 'alias' | 'synthesized' | 'missing';
}

export interface NormalizedMorphAnalysis {
  normalizedTargets: NormalizedMorphTargetRecord[];
  foundCanonicalNames: CanonicalRuntimeMorphTarget[];
  missingCanonicalNames: CanonicalRuntimeMorphTarget[];
  notes: string[];
}

export interface MorphRigClassification {
  tier: MorphRigTier;
  notes: string[];
}

export interface DeterministicPaths {
  jobId: string;
  jobDir: string;
  tempJobDir: string;
  downloadGlbPath: string;
  conversionInputFbxPath: string;
  workerOutputFbxPath: string;
  convertedGlbPath: string;
  finalGlbPath: string;
}

export interface Logger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

export interface CommandSpec {
  command: string;
  args: string[];
  cwd?: string;
  timeoutMs: number;
  env?: Record<string, string>;
}

export interface CommandRunner {
  run(spec: CommandSpec): Promise<void>;
}
