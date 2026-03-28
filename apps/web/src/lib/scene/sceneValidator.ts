import type { SceneSpecDraft, ValidationResult, ValidationIssue } from './sceneTypes';

// ─── Asset Registry Interface ─────────────────────────────────────────────────

export interface AssetRegistry {
  moduleExists(moduleId: string): boolean;
  propExists(propId: string): boolean;
  archetypeExists(archetypeId: string): boolean;
  anchorExists(moduleInstanceId: string, anchorId: string): boolean;
}

// ─── Mock Asset Registry (for tests and the API route) ───────────────────────

const KNOWN_MODULES = ['forest_path_A', 'forest_clearing_B', 'castle_hallway_A'] as const;
const KNOWN_PROPS = ['lantern_hanging', 'barrel_oak', 'bench_stone', 'torch_wall'] as const;
const KNOWN_ARCHETYPES = ['young_supportive_wizard', 'ancient_scholar'] as const;

export class MockAssetRegistry implements AssetRegistry {
  moduleExists(moduleId: string): boolean {
    return (KNOWN_MODULES as readonly string[]).includes(moduleId);
  }

  propExists(propId: string): boolean {
    return (KNOWN_PROPS as readonly string[]).includes(propId);
  }

  archetypeExists(archetypeId: string): boolean {
    return (KNOWN_ARCHETYPES as readonly string[]).includes(archetypeId);
  }

  // The mock has no per-module anchor manifests; return true for any anchor
  // on known modules so tests can exercise other checks independently.
  anchorExists(moduleInstanceId: string, anchorId: string): boolean {
    // Suppress unused-variable warnings — kept as API surface for real impl.
    void moduleInstanceId;
    void anchorId;
    return true;
  }
}

// ─── Deterministic Scene Validator ───────────────────────────────────────────

export class SceneValidator {
  constructor(private readonly assetRegistry: AssetRegistry) {}

  validate(draft: SceneSpecDraft): ValidationResult {
    const issues: ValidationIssue[] = [];

    // ── Hard errors ────────────────────────────────────────────────────────

    // 1. MISSING_SCENE_ID
    if (!draft.scene_id || draft.scene_id.trim() === '') {
      issues.push({
        severity: 'error',
        code: 'MISSING_SCENE_ID',
        message: 'scene_id must be a non-empty string.',
        field: 'scene_id',
      });
    }

    // 2. MISSING_WORLD_FAMILY
    if (!draft.world_family || draft.world_family.trim() === '') {
      issues.push({
        severity: 'error',
        code: 'MISSING_WORLD_FAMILY',
        message: 'world_family must be a non-empty string.',
        field: 'world_family',
      });
    }

    // 3. NO_MODULES
    if (!draft.layout.modules || draft.layout.modules.length === 0) {
      issues.push({
        severity: 'error',
        code: 'NO_MODULES',
        message: 'The scene must contain at least one layout module.',
        field: 'layout.modules',
      });
    } else {
      // 4. MISSING_MODULE_ASSET — check each module individually
      for (const mod of draft.layout.modules) {
        if (!this.assetRegistry.moduleExists(mod.module_id)) {
          issues.push({
            severity: 'error',
            code: 'MISSING_MODULE_ASSET',
            message: `Module asset "${mod.module_id}" (instance "${mod.instance_id}") does not exist in the registry.`,
            field: `layout.modules[${mod.instance_id}].module_id`,
          });
        }
      }
    }

    // 5. MISSING_PROP_ASSET
    for (const prop of draft.props ?? []) {
      if (!this.assetRegistry.propExists(prop.prop_id)) {
        issues.push({
          severity: 'error',
          code: 'MISSING_PROP_ASSET',
          message: `Prop asset "${prop.prop_id}" does not exist in the registry.`,
          field: `props[${prop.prop_id}].prop_id`,
        });
      }
    }

    // 6. MISSING_CHARACTER_ARCHETYPE
    for (const character of draft.characters ?? []) {
      if (!this.assetRegistry.archetypeExists(character.character_archetype)) {
        issues.push({
          severity: 'error',
          code: 'MISSING_CHARACTER_ARCHETYPE',
          message: `Character archetype "${character.character_archetype}" does not exist in the registry.`,
          field: `characters[${character.spawn_anchor}].character_archetype`,
        });
      }
    }

    // 7. NPC_LIMIT_EXCEEDED
    const characterCount = draft.characters?.length ?? 0;
    const maxNpcs = draft.constraints?.max_active_npcs ?? 0;
    if (characterCount > maxNpcs) {
      issues.push({
        severity: 'error',
        code: 'NPC_LIMIT_EXCEEDED',
        message: `Scene has ${characterCount} character(s) but constraints.max_active_npcs is ${maxNpcs}.`,
        field: 'characters',
      });
    }

    // 8. NO_CHARACTERS
    if (characterCount === 0) {
      issues.push({
        severity: 'error',
        code: 'NO_CHARACTERS',
        message: 'The scene must contain at least one character for player interaction.',
        field: 'characters',
      });
    }

    // 9. DISCONNECTED_LAYOUT — warning, not error
    const moduleCount = draft.layout.modules?.length ?? 0;
    const connectionCount = draft.layout.connections?.length ?? 0;
    if (moduleCount > 1 && connectionCount === 0) {
      issues.push({
        severity: 'warning',
        code: 'DISCONNECTED_LAYOUT',
        message: `Scene has ${moduleCount} modules but no connections defined. The layout may be spatially disconnected.`,
        field: 'layout.connections',
      });
    }

    // 10. NEGATIVE_FOG — error
    if (draft.atmosphere?.fog_density != null && draft.atmosphere.fog_density < 0) {
      issues.push({
        severity: 'error',
        code: 'NEGATIVE_FOG',
        message: `atmosphere.fog_density must be >= 0, got ${draft.atmosphere.fog_density}.`,
        field: 'atmosphere.fog_density',
      });
    }

    // ── Soft warnings ──────────────────────────────────────────────────────

    // LOW_NPC_COUNT
    if (characterCount === 1 && maxNpcs >= 3) {
      issues.push({
        severity: 'warning',
        code: 'LOW_NPC_COUNT',
        message: `Scene uses only 1 NPC despite allowing up to ${maxNpcs}. Consider adding more characters to enrich the world.`,
        field: 'characters',
      });
    }

    // HIGH_PROP_DENSITY
    const propCount = draft.props?.length ?? 0;
    if (propCount > 8) {
      issues.push({
        severity: 'warning',
        code: 'HIGH_PROP_DENSITY',
        message: `Scene has ${propCount} props which may hurt rendering performance. Consider reducing to 8 or fewer.`,
        field: 'props',
      });
    }

    // EMPTY_AMBIENT_AUDIO
    if (
      draft.atmosphere?.ambient_audio != null &&
      draft.atmosphere.ambient_audio.trim() === ''
    ) {
      issues.push({
        severity: 'warning',
        code: 'EMPTY_AMBIENT_AUDIO',
        message: 'atmosphere.ambient_audio is empty. Adding ambient audio will significantly improve scene atmosphere.',
        field: 'atmosphere.ambient_audio',
      });
    }

    const valid = issues.every((i) => i.severity !== 'error');
    return { valid, issues };
  }
}
