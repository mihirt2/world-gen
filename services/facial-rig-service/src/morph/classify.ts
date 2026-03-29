import type { MorphRigClassification, NormalizedMorphAnalysis } from '../types.js';

export function classifyMorphRig(analysis: NormalizedMorphAnalysis): MorphRigClassification {
  const found = new Set(analysis.foundCanonicalNames);

  if (
    found.has('jawOpen') &&
    found.has('mouthFunnel') &&
    found.has('mouthPucker') &&
    found.has('mouthSmileLeft') &&
    found.has('mouthSmileRight')
  ) {
    return {
      tier: 'full_facial_morphs',
      notes: [
        'Full facial morph path selected.',
        'Enough canonical speech morph targets are available for viseme-driven runtime lip sync.',
        ...analysis.notes,
      ],
    };
  }

  if (found.has('jawOpen')) {
    return {
      tier: 'jaw_only_fallback',
      notes: [
        'Jaw-only fallback path selected.',
        'Mouth open / jaw motion is available, but full speech morph coverage is incomplete.',
        ...analysis.notes,
      ],
    };
  }

  return {
    tier: 'failure',
    notes: [
      'No useful speech rig could be detected after morph normalization.',
      ...analysis.notes,
    ],
  };
}
