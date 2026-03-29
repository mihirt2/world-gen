import { describe, expect, it } from 'vitest';

import { resolveAtmospherePreset } from './atmosphere';

function hexBrightness(hex: string): number {
  const normalized = hex.replace('#', '');
  const value = normalized.length === 3
    ? normalized.split('').map((char) => char + char).join('')
    : normalized;

  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);

  return (red + green + blue) / 3;
}

describe('resolveAtmospherePreset', () => {
  it('keeps bright forest scenes visibly brighter than moonlit forest scenes', () => {
    const bright = resolveAtmospherePreset({
      paletteId: 'forest',
      lightingPresetId: 'bright_daylight',
      environmentPresetId: 'clear_blue_sky',
      fogDensity: 0.08,
    });

    const moonlit = resolveAtmospherePreset({
      paletteId: 'forest',
      lightingPresetId: 'moonlit_blue',
      environmentPresetId: 'night_fog_soft',
      fogDensity: 0.35,
    });

    expect(hexBrightness(bright.backgroundColor)).toBeGreaterThan(180);
    expect(hexBrightness(bright.backgroundColor)).toBeGreaterThan(hexBrightness(moonlit.backgroundColor));
    expect(bright.ambient.intensity).toBeGreaterThan(moonlit.ambient.intensity);
    expect(bright.directional.intensity).toBeGreaterThan(moonlit.directional.intensity);
    expect(bright.fogFar).toBeGreaterThan(moonlit.fogFar);
  });

  it('pulls fog closer as fog density increases', () => {
    const lowFog = resolveAtmospherePreset({
      paletteId: 'forest',
      lightingPresetId: 'bright_daylight',
      environmentPresetId: 'clear_blue_sky',
      fogDensity: 0.05,
    });

    const heavyFog = resolveAtmospherePreset({
      paletteId: 'forest',
      lightingPresetId: 'bright_daylight',
      environmentPresetId: 'clear_blue_sky',
      fogDensity: 0.8,
    });

    expect(heavyFog.fogNear).toBeLessThan(lowFog.fogNear);
    expect(heavyFog.fogFar).toBeLessThan(lowFog.fogFar);
  });
});
