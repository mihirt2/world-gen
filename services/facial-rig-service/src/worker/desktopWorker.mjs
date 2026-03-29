import {
  FACIAL_RIG_RESULT_STATUS,
  FACIAL_RIG_WORKER_MODES,
} from './types.mjs';

function missingAdapterResult(job) {
  return {
    requestId: job.requestId ?? null,
    mode: FACIAL_RIG_WORKER_MODES.DESKTOP,
    status: FACIAL_RIG_RESULT_STATUS.FAILED,
    errorCode: 'desktop_adapter_required',
    notes: [
      'Desktop mode is only a boundary in this repo.',
      'Provide a desktop adapter to connect to a workstation-specific facial-rig implementation.',
    ],
    speechRig: {
      morphTargets: false,
      jawFallback: false,
    },
  };
}

export function createDesktopFacialRigWorker(options = {}) {
  const { adapter = null } = options;

  return {
    mode: FACIAL_RIG_WORKER_MODES.DESKTOP,
    adapterName: adapter?.name ?? null,
    async process(job) {
      if (!adapter || typeof adapter.process !== 'function') {
        return missingAdapterResult(job);
      }

      const result = await adapter.process(job);
      return {
        mode: FACIAL_RIG_WORKER_MODES.DESKTOP,
        adapterName: adapter.name ?? 'custom-desktop-adapter',
        ...result,
      };
    },
  };
}

