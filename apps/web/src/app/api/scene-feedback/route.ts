import { readFileSync } from 'node:fs';
import path from 'node:path';

import { NextRequest, NextResponse } from 'next/server';
import {
  parseVisualFeedbackRequest,
  VisualFeedbackResponseSchema,
  type CompiledSceneManifest,
  type SceneSpecDraft,
  type SupportedVisualControl,
  type VisualFeedbackResponse,
  type VisualNodeSummary,
  type VisualReviewHistoryEntry,
  type VisualSeerReport,
  type VisualViewCapture,
} from '@world-gen/scene-schema';
import {
  getAtmosphereSupportedVisualControls,
  getLightSupportedVisualControls,
  getModuleSupportedVisualControls,
  getPropSupportedVisualControls,
} from '@world-gen/asset-registry';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const SEER_MODEL = process.env.OPENROUTER_SEER_MODEL ?? 'google/gemini-3-flash-preview';
const APP_TITLE = 'world-gen';

type LegacyFeedbackBody = {
  screenshot_base64?: string | null;
  manifest?: CompiledSceneManifest;
  original_prompt?: string;
  draft?: SceneSpecDraft;
  screenshots?: VisualViewCapture[];
  pass_index?: number;
  review_history?: VisualReviewHistoryEntry[];
};

let cachedPrompt: string | null = null;

function loadSystemPrompt(): string {
  if (cachedPrompt) {
    return cachedPrompt;
  }

  const promptPath = path.join(process.cwd(), 'prompts', 'seer_system.md');
  cachedPrompt = readFileSync(promptPath, 'utf8');
  return cachedPrompt;
}

function normalizeRequest(body: LegacyFeedbackBody) {
  const screenshots =
    body.screenshots && body.screenshots.length > 0
      ? body.screenshots
      : body.screenshot_base64
        ? [
            {
              view_id: 'single_view',
              yaw_deg: 0,
              pitch_deg: 20,
              distance: 12,
              image_base64: body.screenshot_base64,
            },
          ]
        : [];

  return parseVisualFeedbackRequest({
    original_prompt: body.original_prompt,
    manifest: body.manifest,
    draft: body.draft,
    screenshots,
    render_node_summaries: summarizeRenderNodes(body.manifest),
    pass_index: body.pass_index,
    review_history: body.review_history,
  });
}

function summarizeRenderNodes(manifest: CompiledSceneManifest | undefined): VisualNodeSummary[] {
  if (!manifest?.render_plan) {
    return [];
  }

  return manifest.render_plan.nodes.map((node) => {
    if (node.kind === 'module_recipe') {
      return {
        node_id: node.node_id,
        kind: node.kind,
        template_id: node.template_id,
        theme_variant: node.theme_variant,
        current_values: {
          size: node.size,
          rotation: node.transform.rotation,
          surface_id: node.surface_id,
          params: node.params,
          scatter_layers: node.scatter_layers,
          style: node.style ?? null,
        },
        supported_controls: getModuleSupportedVisualControls(node.source_module_id),
      };
    }

    if (node.kind === 'prop_recipe') {
      return {
        node_id: node.node_id,
        kind: node.kind,
        template_id: node.template_id,
        theme_variant: node.theme_variant,
        current_values: {
          world_position: node.world_position,
          anchor_offset: node.anchor_offset ?? null,
          rotation: node.rotation ?? null,
          scale: node.scale ?? null,
          params: node.params,
          style: node.style ?? null,
        },
        supported_controls: getPropSupportedVisualControls(node.source_prop_id),
      };
    }

    return {
      node_id: node.node_id,
      kind: node.kind,
      current_values: {
        position: node.position ?? null,
        color: node.color,
        intensity: node.intensity,
        distance: node.distance ?? null,
      },
      supported_controls: getLightSupportedVisualControls(),
    };
  });
}

function buildSeerUserText(
  manifest: CompiledSceneManifest,
  originalPrompt: string,
  draft: SceneSpecDraft | undefined,
  renderNodeSummaries: VisualNodeSummary[],
  passIndex: number,
  reviewHistory: VisualReviewHistoryEntry[],
): string {
  const atmosphereControls = getAtmosphereSupportedVisualControls();
  const condensedHistory = reviewHistory.slice(-6).map((entry) => ({
    pass_index: entry.pass_index,
    seer_summary: entry.seer_summary,
    seer_should_revise: entry.seer_should_revise,
    seer_blocking_issues: entry.seer_blocking_issues,
    reasoner_summary: entry.reasoner_summary ?? null,
    reasoner_satisfied: entry.reasoner_satisfied ?? null,
  }));

  return [
    `ORIGINAL USER PROMPT:\n${originalPrompt}`,
    `REVIEW LOOP CONTEXT:\n${JSON.stringify({
      pass_index: passIndex,
      prior_pass_count: reviewHistory.length,
      prior_reviews: condensedHistory,
    }, null, 2)}`,
    `CURRENT SCENE SUMMARY:\n${JSON.stringify({
      scene_id: manifest.scene_id,
      world_family: manifest.world_family,
      module_count: manifest.modules.length,
      prop_count: manifest.props.length,
      light_count: manifest.render_plan.nodes.filter((node) => node.kind === 'light').length,
      atmosphere: manifest.atmosphere,
      budget: manifest.budget,
      render_theme: manifest.render_plan?.theme ?? null,
      modules: manifest.modules.map((module) => ({
        instance_id: module.instance_id,
        module_id: module.module_id,
        tags: module.tags,
      })),
      props: manifest.props.map((prop) => ({
        prop_id: prop.prop_id,
        world_position: prop.world_position,
      })),
      draft_visual_overrides: draft?.visual_overrides ?? null,
    }, null, 2)}`,
    `RENDER NODE SUMMARIES:\n${JSON.stringify(renderNodeSummaries, null, 2)}`,
    `ATMOSPHERE CONTROLS:\n${JSON.stringify(atmosphereControls, null, 2)}`,
    'TASK:',
    '- Evaluate the rendered scene across all provided views.',
    '- Compare the current render against unresolved issues from previous passes and verify whether they are actually fixed.',
    '- Judge prompt match, focal hierarchy, spacing, scale, lighting, atmosphere, and clutter.',
    '- Treat this as an iterative review loop, not a one-shot glance. Do not stop while there are still blocking non-nit issues.',
    '- Suggest only supported visual changes.',
    '- If the scene is already good, set should_revise to false and keep the override patch empty.',
  ].join('\n\n');
}

function seerResponseFormat() {
  return {
    type: 'json_schema',
    json_schema: {
      name: 'seer_report',
      strict: true,
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          summary: { type: 'string' },
          overall_score: { type: 'number', minimum: 0, maximum: 1 },
          should_revise: { type: 'boolean' },
          confidence: { type: 'number', minimum: 0, maximum: 1 },
          blocking_visual_issues: {
            type: 'array',
            items: { type: 'string' },
          },
          recommended_revisions: {
            type: 'array',
            items: { type: 'string' },
          },
          view_findings: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                view_id: { type: 'string' },
                summary: { type: 'string' },
                issues: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: ['view_id', 'summary', 'issues'],
            },
          },
          visual_override_patch: {
            type: 'object',
            additionalProperties: false,
            properties: {
              module_overrides: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    node_id: { type: 'string' },
                    size: {
                      type: 'array',
                      items: { type: 'number' },
                      minItems: 3,
                      maxItems: 3,
                    },
                    rotation: {
                      type: 'array',
                      items: { type: 'number' },
                      minItems: 3,
                      maxItems: 3,
                    },
                    surface_id: { type: 'string' },
                    style: {
                      type: 'object',
                      additionalProperties: false,
                      properties: {
                        base_color: { type: 'string' },
                        accent_color: { type: 'string' },
                        emissive_color: { type: 'string' },
                        emissive_intensity: { type: 'number' },
                      },
                    },
                    params: {
                      type: 'object',
                      additionalProperties: {
                        type: ['string', 'number', 'boolean'],
                      },
                    },
                  },
                  required: ['node_id'],
                },
              },
              prop_overrides: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    node_id: { type: 'string' },
                    world_position: {
                      type: 'array',
                      items: { type: 'number' },
                      minItems: 3,
                      maxItems: 3,
                    },
                    anchor_offset: {
                      type: 'array',
                      items: { type: 'number' },
                      minItems: 3,
                      maxItems: 3,
                    },
                    rotation: {
                      type: 'array',
                      items: { type: 'number' },
                      minItems: 3,
                      maxItems: 3,
                    },
                    scale: {
                      type: 'array',
                      items: { type: 'number' },
                      minItems: 3,
                      maxItems: 3,
                    },
                    style: {
                      type: 'object',
                      additionalProperties: false,
                      properties: {
                        base_color: { type: 'string' },
                        accent_color: { type: 'string' },
                        emissive_color: { type: 'string' },
                        emissive_intensity: { type: 'number' },
                      },
                    },
                    params: {
                      type: 'object',
                      additionalProperties: {
                        type: ['string', 'number', 'boolean'],
                      },
                    },
                  },
                  required: ['node_id'],
                },
              },
              light_overrides: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    node_id: { type: 'string' },
                    position: {
                      type: 'array',
                      items: { type: 'number' },
                      minItems: 3,
                      maxItems: 3,
                    },
                    color: { type: 'string' },
                    intensity: { type: 'number' },
                    distance: { type: 'number' },
                  },
                  required: ['node_id'],
                },
              },
              atmosphere_override: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  skybox: { type: 'string' },
                  lighting: { type: 'string' },
                  fog_density: { type: 'number' },
                  ambient_audio: { type: 'string' },
                },
              },
            },
            required: ['module_overrides', 'prop_overrides', 'light_overrides'],
          },
        },
        required: [
          'summary',
          'overall_score',
          'should_revise',
          'confidence',
          'blocking_visual_issues',
          'recommended_revisions',
          'view_findings',
          'visual_override_patch',
        ],
      },
    },
  };
}

async function callSeer(
  prompt: string,
  manifest: CompiledSceneManifest,
  draft: SceneSpecDraft | undefined,
  screenshots: VisualViewCapture[],
  renderNodeSummaries: VisualNodeSummary[],
  passIndex: number,
  reviewHistory: VisualReviewHistoryEntry[],
): Promise<VisualSeerReport> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not set');
  }

  const userContent = [
    {
      type: 'text',
      text: buildSeerUserText(manifest, prompt, draft, renderNodeSummaries, passIndex, reviewHistory),
    },
    ...screenshots.map((shot) => ({
      type: 'image_url',
      image_url: {
        url: `data:image/png;base64,${shot.image_base64}`,
      },
    })),
  ];

  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:3001',
      'X-OpenRouter-Title': APP_TITLE,
    },
    body: JSON.stringify({
      model: SEER_MODEL,
      response_format: seerResponseFormat(),
      messages: [
        { role: 'system', content: loadSystemPrompt() },
        { role: 'user', content: userContent },
      ],
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenRouter seer failed: ${response.status} ${text}`);
  }

  const payload = await response.json() as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = payload.choices?.[0]?.message?.content;

  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new Error('OpenRouter seer returned empty content');
  }

  const parsed = JSON.parse(raw) as VisualSeerReport;
  return parsed;
}

function formatFeedback(report: VisualSeerReport): string {
  const revisions = report.recommended_revisions.slice(0, 3).join(' ');
  return [report.summary, revisions].filter(Boolean).join(' ');
}

export async function POST(request: NextRequest): Promise<NextResponse<VisualFeedbackResponse>> {
  let body: LegacyFeedbackBody;

  try {
    body = await request.json() as LegacyFeedbackBody;
  } catch {
    return NextResponse.json(
      { ok: false, feedback: 'Invalid JSON body.', issues: [], images_analyzed: 0 },
      { status: 400 },
    );
  }

  try {
    const normalized = normalizeRequest(body);
    const seerReport = await callSeer(
      normalized.original_prompt,
      normalized.manifest,
      normalized.draft,
      normalized.screenshots,
      normalized.render_node_summaries,
      normalized.pass_index,
      normalized.review_history,
    );

    const response = VisualFeedbackResponseSchema.parse({
      ok: true,
      feedback: formatFeedback(seerReport),
      issues: [
        ...seerReport.blocking_visual_issues,
        ...seerReport.recommended_revisions,
      ],
      seer_report: seerReport,
      images_analyzed: normalized.screenshots.length,
    });

    return NextResponse.json(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[scene-feedback] seer call failed:', message);
    return NextResponse.json({
      ok: false,
      feedback: 'Visual critique unavailable',
      issues: [],
      images_analyzed: Array.isArray(body.screenshots) ? body.screenshots.length : body.screenshot_base64 ? 1 : 0,
    });
  }
}
