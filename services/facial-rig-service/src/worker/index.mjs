import { createDesktopFacialRigWorker } from './desktopWorker.mjs';
import { createMockFacialRigWorker } from './mockWorker.mjs';
import {
  FACIAL_RIG_MOCK_OUTCOMES,
  FACIAL_RIG_RESULT_STATUS,
  FACIAL_RIG_WORKER_MODES,
} from './types.mjs';

export {
  FACIAL_RIG_MOCK_OUTCOMES,
  FACIAL_RIG_RESULT_STATUS,
  FACIAL_RIG_WORKER_MODES,
  createDesktopFacialRigWorker,
  createMockFacialRigWorker,
};

export function createFacialRigWorker(options = {}) {
  const { mode = FACIAL_RIG_WORKER_MODES.MOCK } = options;

  if (mode === FACIAL_RIG_WORKER_MODES.DESKTOP) {
    return createDesktopFacialRigWorker(options.desktop);
  }

  return createMockFacialRigWorker(options.mock);
}

