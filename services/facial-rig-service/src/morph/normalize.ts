import {
  CANONICAL_RUNTIME_MORPH_TARGETS,
  type CanonicalRuntimeMorphTarget,
  type NormalizedMorphAnalysis,
} from '../types.js';
import { resolveCanonicalMorphTarget } from './aliases.js';

export function normalizeMorphTargets(
  discoveredMorphTargets: string[],
  requiredMorphTargets: string[]
): NormalizedMorphAnalysis {
  const notes: string[] = [];
  const canonicalFound = new Map<
    CanonicalRuntimeMorphTarget,
    { sourceName?: string; strategy: 'direct' | 'alias' | 'synthesized' }
  >();

  for (const morphTarget of discoveredMorphTargets) {
    if (CANONICAL_RUNTIME_MORPH_TARGETS.includes(morphTarget as CanonicalRuntimeMorphTarget)) {
      canonicalFound.set(morphTarget as CanonicalRuntimeMorphTarget, {
        sourceName: morphTarget,
        strategy: 'direct',
      });
      continue;
    }

    const alias = resolveCanonicalMorphTarget(morphTarget);
    if (alias && !canonicalFound.has(alias)) {
      canonicalFound.set(alias, {
        sourceName: morphTarget,
        strategy: 'alias',
      });
    }
  }

  const normalizedTargets = CANONICAL_RUNTIME_MORPH_TARGETS.map((canonicalName) => {
    const found = canonicalFound.get(canonicalName);
    if (found) {
      if (found.strategy === 'alias') {
        notes.push(`Mapped ${found.sourceName} to ${canonicalName}.`);
      }
      return {
        canonicalName,
        sourceName: found.sourceName,
        strategy: found.strategy,
      };
    }

    if (
      canonicalName === 'jawOpen' &&
      discoveredMorphTargets.length > 0 &&
      requiredMorphTargets.includes('jawOpen')
    ) {
      notes.push('Synthesized jawOpen requirement from mouth-open fallback path.');
      return {
        canonicalName,
        strategy: 'synthesized' as const,
      };
    }

    return {
      canonicalName,
      strategy: 'missing' as const,
    };
  });

  return {
    normalizedTargets,
    foundCanonicalNames: normalizedTargets
      .filter((target) => target.strategy !== 'missing')
      .map((target) => target.canonicalName),
    missingCanonicalNames: normalizedTargets
      .filter((target) => target.strategy === 'missing')
      .map((target) => target.canonicalName),
    notes,
  };
}
