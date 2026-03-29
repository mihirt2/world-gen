import OpenAI from 'openai';
import { defaultSceneRegistry } from '@world-gen/asset-registry';
import { SceneSpecDraftSchema } from '@world-gen/scene-schema';
import type { SceneSpecDraft } from '@world-gen/scene-schema';
import {
  createLoggedChatCompletion,
  createSceneLlmClient,
  resolveSceneModel,
} from '@/lib/llm/client';

// ─── OpenRouter client (OpenAI-compatible) ────────────────────────────────────

function getClient(): OpenAI {
  return createSceneLlmClient();
}

const DIRECTOR_MODEL = resolveSceneModel(
  process.env.OPENROUTER_DIRECTOR_MODEL,
  process.env.OPENROUTER_ACTOR_MODEL,
  'nousresearch/hermes-3-llama-3.1-405b'
);

// ─── Director context ─────────────────────────────────────────────────────────

export interface DirectorContext {
  userPrompt: string;
  /** Optional hint; the Director chooses the world_family if absent. */
  worldFamily?: string;
  /** valid world_family ids from the registry */
  worldFamilies: string[];
  /** module_ids from the asset registry. */
  availableModules: string[];
  /** prop_ids from the asset registry. */
  availableProps: string[];
  /** Character archetype IDs (web-layer concept, listed for the Director's reference). */
  availableArchetypes: string[];
  constraints: {
    maxProps: number;
    maxModules: number;
    maxNpcs: number;
  };
}

// ─── System prompt ────────────────────────────────────────────────────────────

function buildSystemPrompt(ctx: DirectorContext): string {
  const moduleReference = ctx.availableModules
    .map((moduleId) => {
      const module = defaultSceneRegistry.modulesById.get(moduleId);
      if (!module) return null;

      const connectors = module.connectors.map((connector) => connector.id).join(', ');
      const anchors = module.anchors
        .map((anchor) => `${anchor.id} (${anchor.tags.join(', ')})`)
        .join(', ');

      return `  ${module.module_id} [world_family=${module.world_family}]
    connectors: ${connectors || 'none'}
    anchors: ${anchors || 'none'}`;
    })
    .filter(Boolean)
    .join('\n');

  return `You are a Scene Director for a 3D world engine. Your role is to read a user prompt describing the desired scene and output a valid SceneSpecDraft JSON document.

AVAILABLE ASSETS
Modules (use module_id values exactly as listed):
${ctx.availableModules.map((m) => `  - ${m}`).join('\n')}

Props (use prop_id values exactly as listed):
${ctx.availableProps.map((p) => `  - ${p}`).join('\n')}

Character archetypes (for reference — include in your scene notes but characters are managed separately):
${ctx.availableArchetypes.map((a) => `  - ${a}`).join('\n')}

CONSTRAINTS
- Max props: ${ctx.constraints.maxProps}
- Max modules: ${ctx.constraints.maxModules}
- Max NPCs: ${ctx.constraints.maxNpcs}
- Valid world_family values: ${ctx.worldFamilies.join(', ')}
${ctx.worldFamily ? `- Target world_family: "${ctx.worldFamily}"` : '- Choose an appropriate world_family from the module catalog.'}

SCENESPECDRAFT SCHEMA (output must match this exactly):
{
  "scene_id": "<uuid string>",
  "dsl_version": "0.1",
  "world_family": "<string matching the modules you choose>",
  "layout": {
    "modules": [
      {
        "module_id": "<module_id from the catalog above>",
        "instance_id": "<short unique string, e.g. m1>",
        "transform": {
          "position": [<x>, <y>, <z>],
          "rotation": [<rx>, <ry>, <rz>],
          "scale": [1, 1, 1]
        }
      }
    ],
    "connections": [
      { "from": "<instance_id>.<connector_id>", "to": "<instance_id>.<connector_id>" }
    ]
  },
  "atmosphere": {
    "skybox": "<string>",
    "lighting": "<string>",
    "fog_density": <number 0–1>,
    "ambient_audio": "<string>"
  },
  "props": [
    { "prop_id": "<prop_id from catalog>", "anchor_ref": "<instance_id>.<anchor_id>" }
  ],
  "ui": {
    "subtitle_mode": "bottom_center",
    "talk_prompt": true,
    "world_journal": true,
    "debug_panel": false
  },
  "constraints": {
    "max_props": ${ctx.constraints.maxProps},
    "max_budget_points": 30,
    "interaction_radius": 3
  }
}

MODULE CONNECTOR AND ANCHOR REFERENCE:
${moduleReference}

PROP ANCHOR KIND REQUIREMENTS:
  lantern_hanging — requires "hanging" tag
  camp_stool      — requires "ground" tag
  rune_obelisk    — requires "focal" tag

RULES:
- Output ONLY valid JSON matching the schema above — no markdown, no extra text.
- world_family must be one of the valid world_family values listed above. Never use a module_id as world_family.
- All module_id and prop_id values must come from the catalog lists above.
- All anchor_ref values must use real anchor IDs from the module connector and anchor reference above.
- anchor_ref must use a real layout instance_id plus a real anchor id, for example "m1.anchor_lantern_01".
- Connections must match real connector IDs listed in the module connector and anchor reference above.
- All modules in a scene must share the same world_family.
- If there are multiple modules, define connections between them.
- Never connect to a connector id that is not listed for that module. Do not invent ids like exit_south if the module only exposes exit_north.
- Do not place more than one prop on the same anchor_ref.
- Do not overlap modules in world space.
- scene_id must be a valid UUID v4.
- dsl_version must be exactly "0.1".`;
}

// ─── User prompt ──────────────────────────────────────────────────────────────

function buildUserPrompt(ctx: DirectorContext): string {
  return `USER PROMPT:
"${ctx.userPrompt}"

Generate a SceneSpecDraft JSON for this prompt. Return ONLY the JSON document.`;
}

// ─── Error correction prompt ──────────────────────────────────────────────────

function buildErrorCorrectionPrompt(
  ctx: DirectorContext,
  previousOutput: string,
  errorMessage: string,
): string {
  return `USER PROMPT:
"${ctx.userPrompt}"

Your previous output failed schema validation with the following error:
${errorMessage}

Previous output (which failed):
${previousOutput.slice(0, 800)}

Please fix the issues and return a valid SceneSpecDraft JSON. Return ONLY the JSON document, no markdown.`;
}

// ─── Strip markdown code fences ───────────────────────────────────────────────

function cleanRaw(raw: string): string {
  return raw.replace(/```(?:json)?\n?/g, '').trim();
}

// ─── Main export: generate a scene draft from the Director ───────────────────

export async function generateSceneDraft(ctx: DirectorContext): Promise<SceneSpecDraft> {
  const client = getClient();
  const systemPrompt = buildSystemPrompt(ctx);

  // First attempt
  const firstCompletion = await createLoggedChatCompletion('scene', 'scene-director-initial', {
    model: DIRECTOR_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: buildUserPrompt(ctx) },
    ],
    temperature: 0.8,
    max_tokens: 1400,
  });

  const firstRaw = firstCompletion.choices[0]?.message?.content ?? '';
  const firstCleaned = cleanRaw(firstRaw);

  let firstParsed: unknown;
  try {
    firstParsed = JSON.parse(firstCleaned);
  } catch (parseError) {
    // JSON parse failed — retry once with an error correction prompt
    const errMsg = parseError instanceof Error ? parseError.message : String(parseError);
    return retryWithCorrection(client, systemPrompt, ctx, firstCleaned, `JSON parse error: ${errMsg}`);
  }

  // Attempt Zod validation
  const zodResult = SceneSpecDraftSchema.safeParse(firstParsed);
  if (zodResult.success) {
    return zodResult.data;
  }

  // Zod validation failed — retry once with an error correction prompt
  const zodError = zodResult.error.issues
    .map((i) => `${i.path.join('.')}: ${i.message}`)
    .join('; ');
  return retryWithCorrection(client, systemPrompt, ctx, firstCleaned, `Schema validation error: ${zodError}`);
}

async function retryWithCorrection(
  client: OpenAI,
  systemPrompt: string,
  ctx: DirectorContext,
  previousOutput: string,
  errorMessage: string,
): Promise<SceneSpecDraft> {
  void client;
  const retryCompletion = await createLoggedChatCompletion('scene', 'scene-director-retry', {
    model: DIRECTOR_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: buildErrorCorrectionPrompt(ctx, previousOutput, errorMessage) },
    ],
    temperature: 0.4,
    max_tokens: 1400,
  });

  const retryRaw = retryCompletion.choices[0]?.message?.content ?? '';
  const retryCleaned = cleanRaw(retryRaw);

  let retryParsed: unknown;
  try {
    retryParsed = JSON.parse(retryCleaned);
  } catch (parseError) {
    const errMsg = parseError instanceof Error ? parseError.message : String(parseError);
    throw new Error(`Director model failed to produce valid JSON after retry: ${errMsg}. Raw output: ${retryCleaned.slice(0, 300)}`);
  }

  // Final Zod parse — throws on failure
  return SceneSpecDraftSchema.parse(retryParsed);
}
