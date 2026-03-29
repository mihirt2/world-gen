'use client';

import { useMemo, useState } from "react";

import type {
  CompiledSceneManifest,
  SceneSpecDraft,
  ValidationIssue,
  VisualSeerReport,
} from "@world-gen/scene-schema";

type LegacyCompatibleManifest = Omit<
  CompiledSceneManifest,
  "render_plan" | "runtime_surfaces" | "trace"
> & {
  render_plan?: CompiledSceneManifest["render_plan"];
  runtime_surfaces?: CompiledSceneManifest["runtime_surfaces"];
  trace?: CompiledSceneManifest["trace"];
};

type DebugPanelProps = {
  manifest?: LegacyCompatibleManifest;
  issues: ValidationIssue[];
};

export interface PlannerFeedback {
  text: string;
  issues: string[];
  imagesAnalyzed?: number;
  seerReport?: VisualSeerReport | null;
}

export interface PlannerIssue {
  code?: string;
  message?: string;
  severity?: string;
  path?: string[];
  suggestion?: string;
}

export interface PlannerToolResult {
  tool_name: string;
  ok: boolean;
  payload: {
    ok?: boolean;
    manifest?: CompiledSceneManifest;
    issues?: Array<PlannerIssue | string>;
    modules?: unknown[];
    props?: unknown[];
    placements?: unknown[];
    overlaps?: unknown[];
    connector_gaps?: unknown[];
    unoccupied_anchor_refs?: string[];
    error?: string;
    [key: string]: unknown;
  };
}

export interface PlannerDirectorTurn {
  intent?: {
    prompt?: string;
    world_family_hint?: string | null;
    environment_tags?: string[];
    mood_tags?: string[];
    object_motifs?: string[];
    interaction_tone?: string | null;
    complexity?: string;
  };
  draft?: SceneSpecDraft;
  notes?: string;
}

export interface PlannerTrace {
  request_id: string;
  director_model?: string | null;
  refiner_model?: string | null;
  preflight_actions?: string[];
  iteration_count?: number;
  termination_reason?: string;
  stage_latencies_ms?: Record<string, number>;
  snapshot_id?: string;
}

export interface PlannerResponse {
  provider?: string;
  director_turn?: PlannerDirectorTurn;
  tool_results?: PlannerToolResult[];
  compiled_manifest?: CompiledSceneManifest;
  planner_trace?: PlannerTrace | null;
  error?: string;
  detail?: string;
  feedback_critique?: string | null;
  validation_issues?: PlannerIssue[];
}

function summarizeNodeCounts(nodes: CompiledSceneManifest["render_plan"]["nodes"]) {
  return nodes.reduce(
    (counts, node) => {
      counts[node.kind] = (counts[node.kind] ?? 0) + 1;
      return counts;
    },
    {} as Record<string, number>,
  );
}

export function DebugPanel({ manifest, issues }: DebugPanelProps) {
  if (!manifest) {
    return (
      <div className="debug-panel">
        <header className="debug-header">
          <div>
            <p className="panel-label">Validation</p>
            <h2>Compiler blocked</h2>
          </div>
          <div className="status-pill status-pill-error">invalid</div>
        </header>

        <section className="debug-section">
          <h3>Issues</h3>
          <ul>
            {issues.map((issue, index) => (
              <li key={`${issue.code}-${index}`}>
                <strong>{issue.code}</strong>
                <span>{issue.message}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  const renderPlan = manifest.render_plan;
  const runtimeSurfaces = manifest.runtime_surfaces;
  const trace = manifest.trace;
  const nodeCounts = renderPlan ? summarizeNodeCounts(renderPlan.nodes) : null;

  return (
    <div className="debug-panel">
      <header className="debug-header">
        <div>
          <p className="panel-label">Manifest</p>
          <h2>{manifest.world_family}</h2>
        </div>
        <div className="status-pill">
          {trace ? trace.termination_reason : "compiled"}
        </div>
      </header>

      <dl className="debug-grid">
        <div>
          <dt>Scene</dt>
          <dd>{manifest.scene_id}</dd>
        </div>
        <div>
          <dt>Modules</dt>
          <dd>{manifest.modules.length}</dd>
        </div>
        <div>
          <dt>Props</dt>
          <dd>{manifest.props.length}</dd>
        </div>
        <div>
          <dt>Budget</dt>
          <dd>
            {manifest.budget.total_points}/{manifest.budget.max_budget_points}
          </dd>
        </div>
        {renderPlan ? (
          <div>
            <dt>Render nodes</dt>
            <dd>{renderPlan.nodes.length}</dd>
          </div>
        ) : null}
        {runtimeSurfaces ? (
          <div>
            <dt>Runtime sockets</dt>
            <dd>{runtimeSurfaces.sockets.length}</dd>
          </div>
        ) : null}
      </dl>

      <section className="debug-section">
        <h3>Atmosphere</h3>
        <ul>
          <li>Skybox: {manifest.atmosphere.skybox}</li>
          <li>Lighting: {manifest.atmosphere.lighting}</li>
          <li>Fog density: {manifest.atmosphere.fog_density.toFixed(2)}</li>
          <li>Audio: {manifest.atmosphere.ambient_audio}</li>
        </ul>
      </section>

      {renderPlan ? (
        <section className="debug-section">
          <h3>Render Plan</h3>
          <ul>
            <li>Theme: {renderPlan.theme.world_family}</li>
            <li>Palette: {renderPlan.theme.palette_id}</li>
            <li>Lighting preset: {renderPlan.theme.lighting_preset_id}</li>
            <li>Environment preset: {renderPlan.theme.environment_preset_id}</li>
            <li>Ground preset: {renderPlan.theme.ground_preset_id}</li>
            {nodeCounts ? (
              <>
                <li>Module recipes: {nodeCounts.module_recipe ?? 0}</li>
                <li>Prop recipes: {nodeCounts.prop_recipe ?? 0}</li>
                <li>Light nodes: {nodeCounts.light ?? 0}</li>
              </>
            ) : null}
          </ul>
        </section>
      ) : null}

      {runtimeSurfaces ? (
        <section className="debug-section">
          <h3>Runtime Surfaces</h3>
          <ul>
            <li>Walkable zones: {runtimeSurfaces.walkable_footprints.length}</li>
            <li>Sockets: {runtimeSurfaces.sockets.length}</li>
            {runtimeSurfaces.sockets.slice(0, 6).map((socket) => (
              <li key={socket.socket_id}>
                {socket.socket_id} [{socket.role}]
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="debug-section">
        <h3>Connections</h3>
        <ul>
          {manifest.connections.map((connection) => (
            <li
              key={`${connection.from.module_instance_id}.${connection.from.connector_id}-${connection.to.module_instance_id}.${connection.to.connector_id}`}
            >
              {connection.from.module_instance_id}.{connection.from.connector_id} to{" "}
              {connection.to.module_instance_id}.{connection.to.connector_id}
            </li>
          ))}
        </ul>
      </section>

      {trace ? (
        <section className="debug-section">
          <h3>Trace</h3>
          <ul>
            <li>Request: {trace.request_id}</li>
            <li>Snapshot: {trace.snapshot_id}</li>
            <li>Iterations: {trace.iteration_count}</li>
            <li>Termination: {trace.termination_reason}</li>
            {trace.director_model ? <li>Director: {trace.director_model}</li> : null}
            {trace.refiner_model ? <li>Refiner: {trace.refiner_model}</li> : null}
            {Object.keys(trace.stage_latencies_ms).length > 0 ? (
              <>
                <li>Stage latencies:</li>
                {Object.entries(trace.stage_latencies_ms).map(([stage, ms]) => (
                  <li key={stage}>
                    {stage}: {ms.toFixed(1)}ms
                  </li>
                ))}
              </>
            ) : null}
          </ul>
        </section>
      ) : null}

      <section className="debug-section">
        <h3>Props</h3>
        <ul>
          {manifest.props.map((prop) => (
            <li key={prop.anchor_ref}>
              <strong>{prop.prop_id}</strong>
              <span>{prop.anchor_ref}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="debug-section">
        <h3>Issues</h3>
        <ul>
          {issues.length === 0 ? <li>No warnings or validation drift.</li> : null}
          {issues.map((issue, index) => (
            <li key={`${issue.code}-${index}`}>
              <strong>{issue.code}</strong>
              <span>{issue.message}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isPlannerIssue(value: unknown): value is PlannerIssue {
  return (
    isRecord(value) &&
    (typeof value.code === "string" || value.code === undefined) &&
    (typeof value.message === "string" || value.message === undefined)
  );
}

function asIssueList(issues: PlannerToolResult["payload"]["issues"] | undefined): PlannerIssue[] {
  if (!Array.isArray(issues)) return [];
  return issues.filter(isPlannerIssue);
}

function summarizeToolResult(result: PlannerToolResult): string {
  const payload = result.payload ?? {};

  switch (result.tool_name) {
    case "list_modules": {
      const modules = Array.isArray(payload.modules) ? payload.modules.length : 0;
      return `${modules} module${modules === 1 ? "" : "s"} listed`;
    }
    case "list_props": {
      const props = Array.isArray(payload.props) ? payload.props.length : 0;
      return `${props} prop${props === 1 ? "" : "s"} listed`;
    }
    case "get_module_details": {
      const connectors = isRecord(payload.module) && Array.isArray(payload.module.connectors)
        ? payload.module.connectors.length
        : 0;
      const anchors = isRecord(payload.module) && Array.isArray(payload.module.anchors)
        ? payload.module.anchors.length
        : 0;
      return `${connectors} connectors, ${anchors} anchors`;
    }
    case "get_prop_details": {
      const anchorKinds = isRecord(payload.prop) && Array.isArray(payload.prop.valid_anchor_kinds)
        ? payload.prop.valid_anchor_kinds.join(", ")
        : "unknown";
      return `valid anchors: ${anchorKinds}`;
    }
    case "auto_layout_scene": {
      const modules = Array.isArray(payload.modules) ? payload.modules.length : 0;
      const connections = Array.isArray(payload.connections) ? payload.connections.length : 0;
      return `${modules} modules, ${connections} connections`;
    }
    case "suggest_prop_placements": {
      const placements = Array.isArray(payload.placements) ? payload.placements.length : 0;
      return `${placements} placement${placements === 1 ? "" : "s"}`;
    }
    case "inspect_scene": {
      const overlaps = Array.isArray(payload.overlaps) ? payload.overlaps.length : 0;
      const gaps = Array.isArray(payload.connector_gaps) ? payload.connector_gaps.length : 0;
      const openAnchors = Array.isArray(payload.unoccupied_anchor_refs)
        ? payload.unoccupied_anchor_refs.length
        : 0;
      return `${overlaps} overlaps, ${gaps} gaps, ${openAnchors} open anchors`;
    }
    case "validate_scene": {
      const issues = asIssueList(payload.issues).length;
      return issues === 0 ? "validation passed" : `${issues} issue${issues === 1 ? "" : "s"}`;
    }
    case "compile_scene": {
      if (payload.manifest && isRecord(payload.manifest)) {
        const modules = Array.isArray(payload.manifest.modules) ? payload.manifest.modules.length : 0;
        const props = Array.isArray(payload.manifest.props) ? payload.manifest.props.length : 0;
        return `compiled ${modules} modules, ${props} props`;
      }
      const issues = asIssueList(payload.issues).length;
      return issues === 0 ? "compile attempted" : `compile blocked by ${issues} issue${issues === 1 ? "" : "s"}`;
    }
    default:
      return payload.error && typeof payload.error === "string" ? payload.error : "tool completed";
  }
}

function deriveTerminationReason(response: PlannerResponse | null | undefined, manifest: CompiledSceneManifest | null) {
  if (manifest?.trace?.termination_reason) {
    return { reason: manifest.trace.termination_reason, source: "manifest trace" as const };
  }

  if (response?.planner_trace?.termination_reason) {
    return { reason: response.planner_trace.termination_reason, source: "planner trace" as const };
  }

  const toolResults = response?.tool_results ?? [];
  const compileResult = [...toolResults].reverse().find((result) => result.tool_name === "compile_scene");

  if (compileResult) {
    if (compileResult.ok && compileResult.payload.manifest) {
      return { reason: "compiled", source: "inferred from compile result" as const };
    }

    if (typeof compileResult.payload.error === "string" && compileResult.payload.error.length > 0) {
      return { reason: "tool_error", source: "inferred from compile error" as const };
    }

    if (asIssueList(compileResult.payload.issues).length > 0) {
      return {
        reason: "validation_unresolved",
        source: "inferred from compile issues" as const,
      };
    }
  }

  if (toolResults.some((result) => typeof result.payload.error === "string" && result.payload.error.length > 0)) {
    return { reason: "tool_error", source: "inferred from tool error" as const };
  }

  if (toolResults.some((result) => result.tool_name === "validate_scene" && result.ok === false)) {
    return {
      reason: "validation_unresolved",
      source: "inferred from validation failures" as const,
    };
  }

  if (toolResults.length > 0) {
    return {
      reason: "max_iterations",
      source: "inferred from exhausted tool history" as const,
    };
  }

  return { reason: "pending", source: "no execution trace" as const };
}

function collectActionableIssues(
  response: PlannerResponse | null | undefined,
  manifest: CompiledSceneManifest | null,
  feedback: PlannerFeedback | null | undefined,
): Array<{ source: string; code: string; message: string; suggestion?: string }> {
  const issues: Array<{ source: string; code: string; message: string; suggestion?: string }> = [];

  for (const issue of response?.validation_issues ?? []) {
    if (!issue.message) continue;
    issues.push({
      source: "planner.validation_issues",
      code: issue.code ?? "ISSUE",
      message: issue.message,
      suggestion: issue.suggestion,
    });
  }

  for (const result of response?.tool_results ?? []) {
    const payloadIssues = asIssueList(result.payload.issues);
    for (const issue of payloadIssues) {
      if (!issue.message) continue;
      issues.push({
        source: result.tool_name,
        code: issue.code ?? "ISSUE",
        message: issue.message,
        suggestion: issue.suggestion,
      });
    }

    if (!result.ok && typeof result.payload.error === "string" && result.payload.error.length > 0) {
      issues.push({
        source: result.tool_name,
        code: "TOOL_ERROR",
        message: result.payload.error,
      });
    }
  }

  if (manifest?.trace?.termination_reason && manifest.trace.termination_reason !== "compiled") {
    issues.push({
      source: "manifest.trace",
      code: "TERMINATION",
      message: `Planner terminated with ${manifest.trace.termination_reason}.`,
    });
  }

  if (
    response?.planner_trace?.termination_reason &&
    response.planner_trace.termination_reason !== "compiled" &&
    response.planner_trace.termination_reason !== manifest?.trace?.termination_reason
  ) {
    issues.push({
      source: "planner_trace",
      code: "TERMINATION",
      message: `Planner terminated with ${response.planner_trace.termination_reason}.`,
    });
  }

  for (const issue of feedback?.issues ?? []) {
    issues.push({
      source: "scene-feedback",
      code: "VISUAL_FEEDBACK",
      message: issue,
    });
  }

  const seen = new Set<string>();
  return issues.filter((issue) => {
    const key = `${issue.source}:${issue.code}:${issue.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function PlannerDebugDrawer({
  response,
  manifest,
  draft,
  prompt,
  feedback,
  errorMessage,
  onReset,
}: {
  response: PlannerResponse | null;
  manifest: CompiledSceneManifest | null;
  draft: SceneSpecDraft | null;
  prompt: string;
  feedback: PlannerFeedback | null;
  errorMessage: string;
  onReset: () => void;
}) {
  const [open, setOpen] = useState(true);
  const [feedbackOpen, setFeedbackOpen] = useState(true);

  const termination = useMemo(() => deriveTerminationReason(response, manifest), [response, manifest]);
  const actionableIssues = useMemo(
    () => collectActionableIssues(response, manifest, feedback),
    [response, manifest, feedback],
  );
  const toolResults = response?.tool_results ?? [];
  const compiledManifest = manifest ?? response?.compiled_manifest ?? null;
  const trace = compiledManifest?.trace ?? response?.planner_trace ?? null;
  const preflightActions =
    trace && "preflight_actions" in trace && Array.isArray(trace.preflight_actions)
      ? trace.preflight_actions
      : [];
  const draftModules = draft?.layout.modules.length ?? 0;
  const draftProps = draft?.props.length ?? 0;
  const manifestModules = compiledManifest?.modules.length ?? 0;
  const manifestProps = compiledManifest?.props.length ?? 0;
  const renderNodeCount = compiledManifest?.render_plan.nodes.length ?? 0;
  const socketCount = compiledManifest?.runtime_surfaces.sockets.length ?? 0;
  const walkableCount = compiledManifest?.runtime_surfaces.walkable_footprints.length ?? 0;
  const provider = response?.provider ?? "unknown";

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed right-4 top-16 z-20 rounded-full border border-white/10 bg-black/70 px-4 py-2 text-xs text-white/70 shadow-xl shadow-black/40 backdrop-blur-md transition-colors hover:text-white hover:border-white/20"
      >
        Open planner debug
      </button>
    );
  }

  return (
    <aside
      className="fixed right-4 top-16 z-20 flex max-h-[calc(100vh-5rem)] w-[min(32rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#050814]/92 shadow-2xl shadow-black/60 backdrop-blur-xl"
    >
      <header className="flex items-start justify-between gap-4 border-b border-white/10 px-4 py-4">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.35em] text-white/40">
            Planner Debug
          </p>
          <h2 className="mt-1 truncate text-sm font-semibold text-white">
            {draft?.scene_id ?? response?.compiled_manifest?.scene_id ?? "Scene pending"}
          </h2>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/55">
            {prompt}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.25em] ${
              compiledManifest
                ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-200"
                : "border-amber-400/25 bg-amber-400/10 text-amber-200"
            }`}
          >
            {compiledManifest ? "compiled" : termination.reason}
          </span>
          <button
            onClick={() => setOpen(false)}
            className="text-[10px] uppercase tracking-[0.25em] text-white/35 transition-colors hover:text-white/70"
          >
            Collapse
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="grid grid-cols-2 gap-2">
          <Metric label="Provider" value={provider} />
          <Metric label="Termination" value={`${termination.reason} (${termination.source})`} />
          <Metric label="Tools" value={String(toolResults.length)} />
          <Metric label="Feedback" value={feedback?.text ? "received" : "none"} />
          <Metric label="Draft modules" value={String(draftModules)} />
          <Metric label="Draft props" value={String(draftProps)} />
          <Metric label="Compiled modules" value={String(manifestModules)} />
          <Metric label="Compiled props" value={String(manifestProps)} />
          <Metric label="Render nodes" value={String(renderNodeCount)} />
          <Metric label="Runtime sockets" value={String(socketCount)} />
          <Metric label="Walkable zones" value={String(walkableCount)} />
          <Metric label="Budget" value={compiledManifest ? `${compiledManifest.budget.total_points}/${compiledManifest.budget.max_budget_points}` : "—"} />
        </div>

        {errorMessage ? (
          <section className="mt-4 rounded-2xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-100">
            <p className="text-[10px] uppercase tracking-[0.25em] text-red-200/70">
              Planner error
            </p>
            <p className="mt-1 leading-relaxed">{errorMessage}</p>
          </section>
        ) : null}

        <section className="mt-4 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.25em] text-white/35">Intent</p>
              <p className="mt-1 text-sm font-medium text-white">
                {response?.director_turn?.intent?.world_family_hint ?? draft?.world_family ?? "No world family hint"}
              </p>
            </div>
            <div className="text-right text-[10px] uppercase tracking-[0.25em] text-white/35">
              {response?.director_turn?.intent?.complexity ?? "unknown"}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs text-white/65">
            {(response?.director_turn?.intent?.environment_tags ?? []).map((tag) => (
              <span key={`env-${tag}`} className="rounded-full border border-white/10 bg-black/20 px-2 py-1">
                {tag}
              </span>
            ))}
            {(response?.director_turn?.intent?.mood_tags ?? []).map((tag) => (
              <span key={`mood-${tag}`} className="rounded-full border border-white/10 bg-black/20 px-2 py-1">
                {tag}
              </span>
            ))}
            {(response?.director_turn?.intent?.object_motifs ?? []).map((tag) => (
              <span key={`motif-${tag}`} className="rounded-full border border-white/10 bg-black/20 px-2 py-1">
                {tag}
              </span>
            ))}
          </div>
          {response?.director_turn?.notes ? (
            <p className="mt-3 text-xs leading-relaxed text-white/55">
              {response.director_turn.notes}
            </p>
          ) : null}
        </section>

        <section className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-[0.3em] text-white/45">
              Tool History
            </h3>
            <span className="text-[10px] text-white/35">
              actual order from planner response
            </span>
          </div>
          <div className="space-y-2">
            {toolResults.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-white/45">
                No tool history returned.
              </div>
            ) : null}
            {toolResults.map((result, index) => {
              const payloadIssues = asIssueList(result.payload.issues);
              const manifestResult = result.payload.manifest;

              return (
                <details
                  key={`${result.tool_name}-${index}`}
                  className="group rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 open:bg-white/[0.05]"
                >
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.28em] text-white/35">
                        #{index + 1}
                      </p>
                      <p className="mt-1 text-sm font-medium text-white">{result.tool_name}</p>
                      <p className="mt-1 text-xs leading-relaxed text-white/55">
                        {summarizeToolResult(result)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] ${
                        result.ok
                          ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-200"
                          : "border-rose-400/25 bg-rose-400/10 text-rose-200"
                      }`}
                    >
                      {result.ok ? "ok" : "failed"}
                    </span>
                  </summary>

                  <div className="mt-3 space-y-2 text-xs text-white/60">
                    {payloadIssues.length > 0 ? (
                      <div className="space-y-2">
                        {payloadIssues.map((issue, issueIndex) => (
                          <div
                            key={`${result.tool_name}-issue-${issueIndex}`}
                            className="rounded-xl border border-amber-400/15 bg-amber-400/8 px-3 py-2"
                          >
                            <p className="font-semibold text-amber-100">
                              {issue.code ?? "ISSUE"}
                            </p>
                            <p className="mt-1 leading-relaxed text-amber-50/85">
                              {issue.message ?? "Unknown issue"}
                            </p>
                            {issue.suggestion ? (
                              <p className="mt-1 leading-relaxed text-amber-50/65">
                                {issue.suggestion}
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {result.payload.error ? (
                      <p className="rounded-xl border border-rose-400/15 bg-rose-400/8 px-3 py-2 text-rose-100">
                        {result.payload.error}
                      </p>
                    ) : null}

                    {result.tool_name === "compile_scene" && manifestResult ? (
                      <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2">
                        <p className="text-white/80">
                          Compiled manifest: {manifestResult.modules?.length ?? 0} modules,{" "}
                          {manifestResult.props?.length ?? 0} props
                        </p>
                        <p className="mt-1 text-white/50">
                          Termination: {manifestResult.trace?.termination_reason ?? "compiled"}
                        </p>
                      </div>
                    ) : null}

                    {result.tool_name === "inspect_scene" ? (
                      <div className="grid grid-cols-3 gap-2">
                        <MiniStat label="Overlaps" value={String(Array.isArray(result.payload.overlaps) ? result.payload.overlaps.length : 0)} />
                        <MiniStat label="Gaps" value={String(Array.isArray(result.payload.connector_gaps) ? result.payload.connector_gaps.length : 0)} />
                        <MiniStat label="Open anchors" value={String(Array.isArray(result.payload.unoccupied_anchor_refs) ? result.payload.unoccupied_anchor_refs.length : 0)} />
                      </div>
                    ) : null}
                  </div>
                </details>
              );
            })}
          </div>
        </section>

        <section className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-[0.3em] text-white/45">
              Actionable Failures
            </h3>
            <span className="text-[10px] text-white/35">
              deduped from tools and feedback
            </span>
          </div>
          <div className="space-y-2">
            {actionableIssues.length === 0 ? (
              <div className="rounded-2xl border border-emerald-400/15 bg-emerald-400/8 px-4 py-3 text-xs text-emerald-100">
                No actionable failures recorded.
              </div>
            ) : null}
            {actionableIssues.map((issue) => (
              <div
                key={`${issue.source}:${issue.code}:${issue.message}`}
                className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3"
              >
                <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.24em] text-white/35">
                  <span>{issue.source}</span>
                  <span>•</span>
                  <span>{issue.code}</span>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-white/80">
                  {issue.message}
                </p>
                {issue.suggestion ? (
                  <p className="mt-1 text-xs leading-relaxed text-amber-100/75">
                    {issue.suggestion}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        <section className="mt-4 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
          <button
            type="button"
            onClick={() => setFeedbackOpen((value) => !value)}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <div>
              <p className="text-[10px] uppercase tracking-[0.3em] text-white/35">
                Feedback Visibility
              </p>
              <p className="mt-1 text-sm font-medium text-white">
                {feedback?.text ? "Visual critique available" : "No visual critique yet"}
              </p>
            </div>
            <span className="text-[10px] uppercase tracking-[0.25em] text-white/40">
              {feedbackOpen ? "collapse" : "expand"}
            </span>
          </button>

          {feedbackOpen && feedback ? (
            <div className="mt-3 space-y-2">
              <p className="text-xs leading-relaxed text-white/70">{feedback.text}</p>
              {feedback.issues.length > 0 ? (
                <ul className="space-y-1">
                  {feedback.issues.map((issue, index) => (
                    <li key={`${issue}-${index}`} className="flex gap-2 text-xs leading-snug text-amber-200/80">
                      <span className="mt-0.5 shrink-0">•</span>
                      <span>{issue}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-white/45">No critique issues reported.</p>
              )}
            </div>
          ) : null}
        </section>

        {trace ? (
          <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-white/45">
                Trace
              </p>
              <p className="text-[10px] uppercase tracking-[0.24em] text-white/35">
                {compiledManifest?.trace ? "actual manifest trace" : "planner response trace"}
              </p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-white/65">
              <MiniStat label="Request" value={trace.request_id} />
              <MiniStat label="Snapshot" value={trace.snapshot_id ?? "pending"} />
              <MiniStat label="Iterations" value={String(trace.iteration_count ?? 0)} />
              <MiniStat label="Termination" value={trace.termination_reason ?? "pending"} />
              {trace.director_model ? <MiniStat label="Director" value={trace.director_model} /> : null}
              {trace.refiner_model ? <MiniStat label="Refiner" value={trace.refiner_model} /> : null}
              {preflightActions.length > 0 ? (
                <MiniStat label="Preflight" value={preflightActions.join(", ")} />
              ) : null}
            </div>
            {trace.stage_latencies_ms && Object.keys(trace.stage_latencies_ms).length > 0 ? (
              <div className="mt-3 space-y-1">
                <p className="text-[10px] uppercase tracking-[0.24em] text-white/35">
                  Stage Latencies
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(trace.stage_latencies_ms).map(([stage, ms]) => (
                    <MiniStat key={stage} label={stage} value={`${ms.toFixed(1)}ms`} />
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
        <p className="text-[10px] uppercase tracking-[0.24em] text-white/35">
          Trust the trace, not the notes
        </p>
        <button
          onClick={onReset}
          className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-[10px] uppercase tracking-[0.22em] text-white/70 transition-colors hover:border-white/20 hover:text-white"
        >
          Build Another
        </button>
      </footer>
    </aside>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2">
      <p className="text-[10px] uppercase tracking-[0.24em] text-white/35">{label}</p>
      <p className="mt-1 text-sm font-medium text-white">{value}</p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2">
      <p className="text-[10px] uppercase tracking-[0.2em] text-white/35">{label}</p>
      <p className="mt-1 break-words text-xs leading-relaxed text-white/75">{value}</p>
    </div>
  );
}
