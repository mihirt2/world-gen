import { validateSceneSpec, type SceneValidationResult } from '@world-gen/world-engine';
import { defaultSceneRegistry } from '@world-gen/asset-registry';
import type { SceneSpecDraft } from '@world-gen/scene-schema';
import type { ValidationResult } from './sceneTypes';

export type { SceneValidationResult };

/**
 * Validates a SceneSpecDraft against the real asset registry.
 * Returns the canonical SceneValidationResult from @world-gen/world-engine.
 */
export function validateDraft(draft: SceneSpecDraft): SceneValidationResult {
  return validateSceneSpec(draft, defaultSceneRegistry);
}

/**
 * Converts a SceneValidationResult into the web-layer ValidationResult shape
 * expected by criticModel.ts and the API routes.
 */
export function toValidationResult(result: SceneValidationResult): ValidationResult {
  return {
    valid: result.ok,
    issues: result.issues,
  };
}

/**
 * Validates a SceneSpecDraft and returns the simplified ValidationResult used
 * by the web layer (criticModel, refinementLoop, API routes).
 */
export function validateDraftSimple(draft: SceneSpecDraft): ValidationResult {
  return toValidationResult(validateDraft(draft));
}
