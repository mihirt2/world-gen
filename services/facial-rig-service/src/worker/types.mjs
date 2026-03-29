export const FACIAL_RIG_WORKER_MODES = Object.freeze({
  MOCK: 'mock',
  DESKTOP: 'desktop',
});

export const FACIAL_RIG_MOCK_OUTCOMES = Object.freeze({
  FULL_FACIAL_RIG: 'full_facial_rig',
  JAW_ONLY_FALLBACK: 'jaw_only_fallback',
  FAILURE: 'failure',
});

export const FACIAL_RIG_RESULT_STATUS = Object.freeze({
  COMPLETED: 'completed',
  FALLBACK: 'fallback',
  FAILED: 'failed',
});

export function isMockOutcome(value) {
  return Object.values(FACIAL_RIG_MOCK_OUTCOMES).includes(value);
}

