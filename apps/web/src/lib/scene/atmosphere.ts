export type AtmospherePaletteId = "forest" | "castle" | "neon" | "academy" | "default";

type LightConfig = {
  intensity: number;
  color: string;
};

type DirectionalConfig = LightConfig & {
  position: [number, number, number];
};

type PointAccent = LightConfig & {
  position: [number, number, number];
  distance: number;
};

type HemisphereConfig = {
  intensity: number;
  skyColor: string;
  groundColor: string;
};

export type ResolvedAtmospherePreset = {
  backgroundColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  ambient: LightConfig;
  directional: DirectionalConfig;
  hemisphere?: HemisphereConfig;
  accents: PointAccent[];
};

type PresetSeed = Omit<ResolvedAtmospherePreset, "fogNear" | "fogFar">;

const BASE_PRESETS: Record<AtmospherePaletteId, PresetSeed> = {
  forest: {
    backgroundColor: "#a9cff6",
    fogColor: "#d8ecff",
    ambient: { intensity: 0.45, color: "#b8d5c4" },
    directional: { position: [8, 16, 10], intensity: 0.9, color: "#fff0d8" },
    hemisphere: { intensity: 0.5, skyColor: "#d9eeff", groundColor: "#5f7850" },
    accents: [{ position: [0, 7, 0], intensity: 0.18, color: "#86cda2", distance: 32 }],
  },
  castle: {
    backgroundColor: "#d9d7d1",
    fogColor: "#e6dfd5",
    ambient: { intensity: 0.34, color: "#d7c3a1" },
    directional: { position: [-4, 14, -2], intensity: 0.82, color: "#ffe0a5" },
    hemisphere: { intensity: 0.22, skyColor: "#ede7dc", groundColor: "#7a6e60" },
    accents: [{ position: [0, 5, 0], intensity: 0.24, color: "#ffb05a", distance: 26 }],
  },
  neon: {
    backgroundColor: "#0d1026",
    fogColor: "#241040",
    ambient: { intensity: 0.18, color: "#27123f" },
    directional: { position: [0, 20, 0], intensity: 0.26, color: "#5c43c7" },
    hemisphere: { intensity: 0.1, skyColor: "#29114d", groundColor: "#090d18" },
    accents: [{ position: [0, 3, 0], intensity: 0.55, color: "#d84dff", distance: 34 }],
  },
  academy: {
    backgroundColor: "#2a2348",
    fogColor: "#5a4a83",
    ambient: { intensity: 0.24, color: "#6f5cab" },
    directional: { position: [3, 14, 5], intensity: 0.55, color: "#b69cff" },
    hemisphere: { intensity: 0.16, skyColor: "#6953aa", groundColor: "#221936" },
    accents: [
      { position: [0, 8, 0], intensity: 0.45, color: "#cf87ff", distance: 36 },
      { position: [-10, 4, -10], intensity: 0.24, color: "#69a9ff", distance: 20 },
    ],
  },
  default: {
    backgroundColor: "#9ebfe8",
    fogColor: "#d5e5f8",
    ambient: { intensity: 0.4, color: "#b7d0e8" },
    directional: { position: [8, 12, 8], intensity: 0.85, color: "#eff7ff" },
    hemisphere: { intensity: 0.3, skyColor: "#d8ecff", groundColor: "#6a7b68" },
    accents: [],
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeToken(token: string | null | undefined): string {
  return (token ?? "").trim().toLowerCase();
}

function applyEnvironmentOverride(
  preset: PresetSeed,
  environmentToken: string,
): PresetSeed {
  if (
    environmentToken.includes("clear") ||
    environmentToken.includes("blue_sky") ||
    environmentToken.includes("day")
  ) {
    return {
      ...preset,
      backgroundColor: "#8fc7ff",
      fogColor: "#dff1ff",
      accents: [],
    };
  }

  if (environmentToken.includes("sunset") || environmentToken.includes("orange")) {
    return {
      ...preset,
      backgroundColor: "#f1b27a",
      fogColor: "#f8d4b3",
    };
  }

  if (environmentToken.includes("overcast") || environmentToken.includes("grey")) {
    return {
      ...preset,
      backgroundColor: "#b6c0cb",
      fogColor: "#d7dde3",
    };
  }

  if (
    environmentToken.includes("night") ||
    environmentToken.includes("moon") ||
    environmentToken.includes("starlit")
  ) {
    return {
      ...preset,
      backgroundColor: "#0b1220",
      fogColor: "#1c2f4d",
    };
  }

  if (environmentToken.includes("mystical") || environmentToken.includes("arcane")) {
    return {
      ...preset,
      backgroundColor: "#21193d",
      fogColor: "#59478d",
    };
  }

  if (environmentToken.includes("neon")) {
    return {
      ...preset,
      backgroundColor: "#10051f",
      fogColor: "#381261",
    };
  }

  return preset;
}

function applyLightingOverride(
  preset: PresetSeed,
  lightingToken: string,
): PresetSeed {
  if (lightingToken.includes("bright") || lightingToken.includes("daylight")) {
    return {
      ...preset,
      ambient: { intensity: 0.68, color: "#f1f7ea" },
      directional: { position: [10, 18, 12], intensity: 1.35, color: "#fff4db" },
      hemisphere: { intensity: 0.72, skyColor: "#d7efff", groundColor: "#718d58" },
      accents: [],
    };
  }

  if (lightingToken.includes("warm") || lightingToken.includes("golden") || lightingToken.includes("torch")) {
    return {
      ...preset,
      ambient: { intensity: 0.42, color: "#f1d0a3" },
      directional: { position: [-2, 13, 6], intensity: 0.95, color: "#ffd48a" },
      hemisphere: { intensity: 0.2, skyColor: "#ffe5c2", groundColor: "#6e5842" },
    };
  }

  if (lightingToken.includes("moon") || lightingToken.includes("deep_blue")) {
    return {
      ...preset,
      ambient: { intensity: 0.24, color: "#627cb5" },
      directional: { position: [5, 10, 5], intensity: 0.52, color: "#bfd3ff" },
      hemisphere: { intensity: 0.16, skyColor: "#7da0d6", groundColor: "#22352c" },
      accents: [{ position: [0, 6, 0], intensity: 0.34, color: "#5ac7a3", distance: 22 }],
    };
  }

  if (lightingToken.includes("neon")) {
    return {
      ...preset,
      ambient: { intensity: 0.15, color: "#26103d" },
      directional: { position: [0, 18, 0], intensity: 0.22, color: "#5a41d4" },
      hemisphere: { intensity: 0.08, skyColor: "#3a1d63", groundColor: "#090c18" },
      accents: [{ position: [0, 3, 0], intensity: 0.6, color: "#ff4fe1", distance: 34 }],
    };
  }

  if (lightingToken.includes("arcane") || lightingToken.includes("mystical")) {
    return {
      ...preset,
      ambient: { intensity: 0.28, color: "#8f7ad8" },
      directional: { position: [4, 14, 3], intensity: 0.66, color: "#c8b2ff" },
      hemisphere: { intensity: 0.18, skyColor: "#8f78cf", groundColor: "#281d41" },
      accents: [{ position: [0, 8, 0], intensity: 0.48, color: "#d58cff", distance: 36 }],
    };
  }

  return preset;
}

export function resolveAtmospherePreset(input: {
  paletteId: string | null | undefined;
  lightingPresetId: string | null | undefined;
  environmentPresetId: string | null | undefined;
  fogDensity: number | null | undefined;
}): ResolvedAtmospherePreset {
  const paletteId =
    input.paletteId === "forest" ||
    input.paletteId === "castle" ||
    input.paletteId === "neon" ||
    input.paletteId === "academy"
      ? input.paletteId
      : "default";

  const lightingToken = normalizeToken(input.lightingPresetId);
  const environmentToken = normalizeToken(input.environmentPresetId);
  const fogDensity = clamp(input.fogDensity ?? 0.15, 0, 1);

  let preset = BASE_PRESETS[paletteId];
  preset = applyEnvironmentOverride(preset, environmentToken);
  preset = applyLightingOverride(preset, lightingToken);

  const fogNear = Math.max(8, 24 - fogDensity * 14);
  const fogFar = Math.max(fogNear + 18, 150 - fogDensity * 100);

  return {
    ...preset,
    fogNear,
    fogFar,
  };
}
