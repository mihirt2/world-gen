import {
  FACIAL_RIG_MOCK_OUTCOMES,
  FACIAL_RIG_RESULT_STATUS,
  FACIAL_RIG_WORKER_MODES,
} from './types.mjs';

function buildDefaultAssetUrl(job, outcome) {
  const requestId = encodeURIComponent(job.requestId ?? 'unknown');
  return `mock://facial-rig/${requestId}/${outcome}.glb`;
}

function buildBaseResult(job, outcome) {
  return {
    requestId: job.requestId ?? null,
    mode: FACIAL_RIG_WORKER_MODES.MOCK,
    outcome,
    notes: [],
    speechRig: {
      morphTargets: false,
      jawFallback: false,
    },
  };
}

export function createMockFacialRigWorker(options = {}) {
  const {
    defaultOutcome = FACIAL_RIG_MOCK_OUTCOMES.FULL_FACIAL_RIG,
    outcomeResolver,
    assetUrlBuilder = buildDefaultAssetUrl,
  } = options;

  return {
    mode: FACIAL_RIG_WORKER_MODES.MOCK,
    async process(job) {
      const outcome = outcomeResolver ? outcomeResolver(job) : defaultOutcome;

      switch (outcome) {
        case FACIAL_RIG_MOCK_OUTCOMES.FULL_FACIAL_RIG:
          return {
            ...buildBaseResult(job, outcome),
            status: FACIAL_RIG_RESULT_STATUS.COMPLETED,
            riggedGlbUrl: assetUrlBuilder(job, outcome),
            notes: [
              'Mock worker produced a full facial rig.',
              'Speech morph targets are available for viseme-driven lip sync.',
            ],
            speechRig: {
              morphTargets: true,
              jawFallback: true,
            },
          };
        case FACIAL_RIG_MOCK_OUTCOMES.JAW_ONLY_FALLBACK:
          return {
            ...buildBaseResult(job, outcome),
            status: FACIAL_RIG_RESULT_STATUS.FALLBACK,
            riggedGlbUrl: assetUrlBuilder(job, outcome),
            notes: [
              'Mock worker produced jaw-only speech rigging.',
              'Runtime should use jaw-bone fallback when morph targets are unavailable.',
            ],
            speechRig: {
              morphTargets: false,
              jawFallback: true,
            },
          };
        case FACIAL_RIG_MOCK_OUTCOMES.FAILURE:
        default:
          return {
            ...buildBaseResult(job, FACIAL_RIG_MOCK_OUTCOMES.FAILURE),
            status: FACIAL_RIG_RESULT_STATUS.FAILED,
            errorCode: 'mock_failure',
            notes: [
              'Mock worker intentionally failed facial-rig generation.',
              'Runtime should fall back to the unrigged/generated avatar path.',
            ],
            speechRig: {
              morphTargets: false,
              jawFallback: false,
            },
          };
      }
    },
  };
}

