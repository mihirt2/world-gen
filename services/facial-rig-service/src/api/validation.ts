import type { FacialRigRequest } from '../types.js';

function requireString(value: unknown, field: keyof FacialRigRequest): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${field} is required`);
  }
  return value.trim();
}

export function validateFacialRigRequest(input: unknown): FacialRigRequest {
  const body = input as Record<string, unknown>;
  const animationPlan = Array.isArray(body.animationPlan)
    ? body.animationPlan.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    : [];
  const requiredMorphTargets = Array.isArray(body.requiredMorphTargets)
    ? body.requiredMorphTargets.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    : [];

  return {
    glbUrl: requireString(body.glbUrl, 'glbUrl'),
    previewUrl: typeof body.previewUrl === 'string' ? body.previewUrl.trim() : undefined,
    requestId: requireString(body.requestId, 'requestId'),
    displayName: requireString(body.displayName, 'displayName'),
    contentSummary: requireString(body.contentSummary, 'contentSummary'),
    systemPrompt: requireString(body.systemPrompt, 'systemPrompt'),
    animationPlan,
    requiredMorphTargets,
  };
}
