import type { CompiledSceneManifest, ValidationIssue } from "@world-gen/scene-schema";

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
