import type { CanonicalRuntimeMorphTarget } from '../types.js';

const ALIAS_MAP: Record<string, CanonicalRuntimeMorphTarget> = {
  jawopen: 'jawOpen',
  mouthopen: 'jawOpen',
  mouthopened: 'jawOpen',
  mouthmerged: 'jawOpen',
  mouthopenasmorph: 'jawOpen',
  arkitjawopen: 'jawOpen',
  mouthfunnel: 'mouthFunnel',
  mouthshrugupper: 'mouthFunnel',
  mouthpucker: 'mouthPucker',
  lipspucker: 'mouthPucker',
  mouthsmileleft: 'mouthSmileLeft',
  mouthsmileright: 'mouthSmileRight',
};

export function normalizeMorphAliasKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function resolveCanonicalMorphTarget(value: string): CanonicalRuntimeMorphTarget | null {
  const normalized = normalizeMorphAliasKey(value);
  return ALIAS_MAP[normalized] ?? null;
}
