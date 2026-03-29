export const FEEDBACK_PROMPT_TYPES = ['environment', 'character', 'scene_edit'] as const;
export const FEEDBACK_MODES = ['mock', 'vllm'] as const;
export const STREAMABLE_FEEDBACK_FIELDS = ['summary', 'revisedPrompt'] as const;

export type FeedbackPromptType = (typeof FEEDBACK_PROMPT_TYPES)[number];
export type FeedbackMode = (typeof FEEDBACK_MODES)[number];
export type StreamableFeedbackField = (typeof STREAMABLE_FEEDBACK_FIELDS)[number];

export interface FeedbackRequest {
  promptType: FeedbackPromptType;
  prompt: string;
  context?: string;
  mode?: FeedbackMode;
  stream?: boolean;
}

export interface FeedbackResponse {
  summary: string;
  suggestions: string[];
  warnings: string[];
  followUpQuestions: string[];
  structuredTags: string[];
  qualityScore: number;
  revisedPrompt: string;
}

export interface FeedbackHealth {
  ok: true;
  mode: FeedbackMode;
  model: string;
}

export type FeedbackStreamEvent =
  | { type: 'status'; message: string }
  | { type: 'partial'; field: StreamableFeedbackField; value: string }
  | { type: 'complete'; feedback: FeedbackResponse }
  | { type: 'error'; message: string };

function assertObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function assertStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`${label} must be an array of strings`);
  }
  return value;
}

export function assertFeedbackRequest(value: unknown): FeedbackRequest {
  const candidate = assertObject(value, 'Request body');
  const promptType = candidate.promptType;
  const prompt = candidate.prompt;
  const context = candidate.context;
  const mode = candidate.mode;
  const stream = candidate.stream;

  if (typeof promptType !== 'string' || !FEEDBACK_PROMPT_TYPES.includes(promptType as FeedbackPromptType)) {
    throw new Error('promptType must be environment, character, or scene_edit');
  }
  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    throw new Error('prompt must be a non-empty string');
  }
  if (context !== undefined && typeof context !== 'string') {
    throw new Error('context must be a string when provided');
  }
  if (mode !== undefined && (typeof mode !== 'string' || !FEEDBACK_MODES.includes(mode as FeedbackMode))) {
    throw new Error('mode must be mock or vllm when provided');
  }
  if (stream !== undefined && typeof stream !== 'boolean') {
    throw new Error('stream must be a boolean when provided');
  }

  return {
    promptType: promptType as FeedbackPromptType,
    prompt: prompt.trim(),
    context,
    mode: mode as FeedbackMode | undefined,
    stream,
  };
}

export function assertFeedbackResponse(value: unknown): FeedbackResponse {
  const candidate = assertObject(value, 'Feedback response');
  const summary = candidate.summary;
  const qualityScore = candidate.qualityScore;
  const revisedPrompt = candidate.revisedPrompt;

  if (typeof summary !== 'string' || summary.trim().length === 0) {
    throw new Error('summary must be a non-empty string');
  }
  if (typeof qualityScore !== 'number' || Number.isNaN(qualityScore) || qualityScore < 0 || qualityScore > 100) {
    throw new Error('qualityScore must be a number between 0 and 100');
  }
  if (typeof revisedPrompt !== 'string' || revisedPrompt.trim().length === 0) {
    throw new Error('revisedPrompt must be a non-empty string');
  }

  return {
    summary: summary.trim(),
    suggestions: assertStringArray(candidate.suggestions, 'suggestions'),
    warnings: assertStringArray(candidate.warnings, 'warnings'),
    followUpQuestions: assertStringArray(candidate.followUpQuestions, 'followUpQuestions'),
    structuredTags: assertStringArray(candidate.structuredTags, 'structuredTags'),
    qualityScore,
    revisedPrompt: revisedPrompt.trim(),
  };
}

export function assertFeedbackHealth(value: unknown): FeedbackHealth {
  const candidate = assertObject(value, 'Health payload');
  const mode = candidate.mode;
  const model = candidate.model;

  if (candidate.ok !== true) {
    throw new Error('ok must be true');
  }
  if (typeof mode !== 'string' || !FEEDBACK_MODES.includes(mode as FeedbackMode)) {
    throw new Error('mode must be mock or vllm');
  }
  if (typeof model !== 'string' || model.trim().length === 0) {
    throw new Error('model must be a non-empty string');
  }

  return {
    ok: true,
    mode: mode as FeedbackMode,
    model: model.trim(),
  };
}

export function assertFeedbackStreamEvent(value: unknown): FeedbackStreamEvent {
  const candidate = assertObject(value, 'Feedback stream event');
  const type = candidate.type;

  if (type === 'status') {
    if (typeof candidate.message !== 'string' || candidate.message.trim().length === 0) {
      throw new Error('status events require a message');
    }
    return { type, message: candidate.message };
  }

  if (type === 'partial') {
    if (
      typeof candidate.field !== 'string' ||
      !STREAMABLE_FEEDBACK_FIELDS.includes(candidate.field as StreamableFeedbackField)
    ) {
      throw new Error('partial events require a valid field');
    }
    if (typeof candidate.value !== 'string') {
      throw new Error('partial events require a string value');
    }
    return {
      type,
      field: candidate.field as StreamableFeedbackField,
      value: candidate.value,
    };
  }

  if (type === 'complete') {
    return {
      type,
      feedback: assertFeedbackResponse(candidate.feedback),
    };
  }

  if (type === 'error') {
    if (typeof candidate.message !== 'string' || candidate.message.trim().length === 0) {
      throw new Error('error events require a message');
    }
    return { type, message: candidate.message };
  }

  throw new Error('type must be status, partial, complete, or error');
}
