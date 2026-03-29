import { describe, expect, it } from 'vitest';
import { resolveAvatarSource } from './gltfLoader';

describe('resolveAvatarSource', () => {
  it('prefers a generated avatar URL override when available', () => {
    expect(
      resolveAvatarSource(
        'avatar_wizard_young_f',
        'https://example.com/generated/hero.glb'
      )
    ).toBe('https://example.com/generated/hero.glb');
  });

  it('falls back to the registered avatar asset path', () => {
    expect(resolveAvatarSource('avatar_wizard_young_f')).toBe(
      '/avatars/wizard_young_f.glb'
    );
  });

  it('returns null when neither an override nor a registered asset exists', () => {
    expect(resolveAvatarSource('missing_avatar')).toBeNull();
  });
});
