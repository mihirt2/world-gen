import type { FeedbackPromptType, FeedbackRequest, FeedbackResponse } from '@world-gen/vllm-feedback-types';

function toTitleCase(value: FeedbackPromptType): string {
  return value.replace('_', ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function computeScore(prompt: string): number {
  const lengthScore = Math.min(prompt.trim().length / 2.2, 55);
  const specificityBonus = /(lighting|mood|silhouette|layout|camera|materials|voice|goal|constraint)/i.test(prompt)
    ? 20
    : 0;
  const revisionPenalty = /(thing|nice|cool|good|interesting)/i.test(prompt) ? 10 : 0;
  return Math.max(35, Math.min(95, Math.round(lengthScore + specificityBonus - revisionPenalty)));
}

export function buildMockFeedbackResponse(request: FeedbackRequest, _model: string): FeedbackResponse {
  const score = computeScore(request.prompt);
  const label = toTitleCase(request.promptType);
  const revisedPrompt = `${request.prompt.trim()}. Keep the output grounded, specific, and production-ready.`;

  return {
    summary: `${label} prompt is readable, but it can be more specific about constraints, focal points, and expected output quality.`,
    suggestions: [
      `State one clear success criterion for this ${request.promptType.replace('_', ' ')} prompt.`,
      'Name one visual anchor or behavioral constraint explicitly.',
      'Reduce vague adjectives and replace them with concrete nouns or actions.',
    ],
    warnings: [
      'The prompt may leave too much room for generic output if the model is under-specified.',
    ],
    followUpQuestions: [
      'What is the single most important thing this output must preserve?',
      'What should the model avoid changing or inventing?',
    ],
    structuredTags: [
      request.promptType,
      score >= 75 ? 'high-signal' : 'needs-clarity',
      request.mode === 'vllm' ? 'live-model' : 'mock-review',
    ],
    qualityScore: score,
    revisedPrompt,
  };
}
