export interface CharacterInput {
  requestId?: string;
  description: string;
  preferredName?: string;
}

export interface GeneratedCharacterPrompt {
  requestId: string;
  displayName: string;
  roleLabel: string;
  contentSummary: string;
  systemPrompt: string;
  visualPrompt: string;
  negativePrompt: string;
  animationPlan: string[];
}

export interface GeneratedImageAsset {
  jobId: string;
  imageUrl: string;
  provider: 'fal';
  model: string;
}

export interface GeneratedMeshAsset {
  jobId?: string;
  glbUrl?: string;
  meshUrl?: string;
  previewUrl?: string;
  provider: 'meshy';
}

export type FacialRiggingStrategy = 'http_facial_rig' | 'none';

export interface FacialRiggingResult {
  strategy: FacialRiggingStrategy;
  status: 'completed' | 'not_configured' | 'failed';
  riggedGlbUrl?: string;
  notes: string[];
}

export type RiggingStrategy = 'mixamo_manual' | 'http_autorig';

export interface RiggingResult {
  strategy: RiggingStrategy;
  status: 'pending_manual' | 'completed' | 'not_configured';
  riggedGlbUrl?: string;
  notes: string[];
}

export interface CharacterPipelineResult {
  requestId: string;
  prompt: GeneratedCharacterPrompt;
  design2d?: GeneratedImageAsset;
  mesh3d?: GeneratedMeshAsset;
  facialRigging: FacialRiggingResult;
  rigging: RiggingResult;
  cache?: {
    hit: boolean;
    matchedName?: string;
    similarity?: number;
  };
  stageErrors?: {
    fal?: string;
    meshy?: string;
    facialRigging?: string;
    rigging?: string;
  };
}

export interface CharacterPipelineOptions {
  falModel?: string;
  facialRiggingStrategy?: FacialRiggingStrategy;
  riggingStrategy?: RiggingStrategy;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
}
