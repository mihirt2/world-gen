/**
 * @deprecated Legacy TypeScript Director path.
 * The supported MVP planner lives in services/orchestrator and is reached via /api/orchestrate.
 */
import OpenAI from 'openai';
import { SceneSpecDraftSchema } from '@world-gen/scene-schema';
import type { SceneSpecDraft } from '@world-gen/scene-schema';

// ─── OpenRouter client (OpenAI-compatible) ────────────────────────────────────

function getClient(): OpenAI {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is not set');
  return new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey,
    defaultHeaders: {
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'world-gen',
    },
  });
}

const DIRECTOR_MODEL =
  process.env.OPENROUTER_DIRECTOR_MODEL ??
  process.env.OPENROUTER_ACTOR_MODEL ??
  'nousresearch/hermes-3-llama-3.1-405b';

// ─── Director context ─────────────────────────────────────────────────────────

export interface DirectorContext {
  userPrompt: string;
  /** Optional hint; the Director chooses the world_family if absent. */
  worldFamily?: string;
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

CONNECTOR IDS REFERENCE (use these when wiring connections):
  forest_path_A:    entry_south, exit_north
  forest_clearing_B: entry_south, exit_north, entry_west
  forest_overlook_C: entry_south, exit_east

ANCHOR IDS REFERENCE (use these for prop anchor_ref):
  forest_path_A:    anchor_lantern_02 (hanging, path_edge), anchor_crate_01 (ground, path_edge)
  forest_clearing_B: anchor_lantern_01 (hanging, visible), anchor_stool_01 (ground, conversation), anchor_focus_01 (ground, focal)
  forest_overlook_C: anchor_signal_01 (hanging, focal), anchor_bench_01 (ground, vista)

PROP ANCHOR KIND REQUIREMENTS:
  lantern_hanging — requires "hanging" tag
  camp_stool      — requires "ground" tag
  rune_obelisk    — requires "focal" tag

RULES:
- Output ONLY valid JSON matching the schema above — no markdown, no extra text.
- All module_id and prop_id values must come from the catalog lists above.
- All anchor_ref values must use real anchor IDs from the reference above.
- Connections must match real connector IDs listed above.
- All modules in a scene must share the same world_family.
- If there are multiple modules, define connections between them.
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
  const firstCompletion = await client.chat.completions.create({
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
  const retryCompletion = await client.chat.completions.create({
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
