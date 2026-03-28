import type { CompiledSceneManifest, ValidationIssue } from "@world-gen/scene-schema";

type DebugPanelProps = {
  manifest?: CompiledSceneManifest;
  issues: ValidationIssue[];
};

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

  return (
    <div className="debug-panel">
      <header className="debug-header">
        <div>
          <p className="panel-label">Manifest</p>
          <h2>{manifest.world_family}</h2>
        </div>
        <div className="status-pill">compiled</div>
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
