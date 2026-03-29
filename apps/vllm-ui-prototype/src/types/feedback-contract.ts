export const FEEDBACK_TARGETS = [
  "environment",
  "character",
  "scene-edit",
] as const;

export type FeedbackTarget = (typeof FEEDBACK_TARGETS)[number];

export type FeedbackStatus =
  | "idle"
  | "debouncing"
  | "loading"
  | "ok"
  | "warn"
  | "error";

export interface FeedbackContext {
  sessionId?: string;
  cursor?: string | null;
}

export interface FeedbackRequest {
  target: FeedbackTarget;
  prompt: string;
  context?: FeedbackContext;
}

export interface FeedbackResponse {
  target: FeedbackTarget;
  status: Exclude<FeedbackStatus, "idle" | "debouncing" | "loading">;
  summary: string;
  score?: number | null;
  suggestions: string[];
  issues?: string[];
  provider?: string;
  model?: string;
}
