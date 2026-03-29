import { DebugPanel } from "@/components/debug-panel";
import { ScenePreview } from "@/components/scene-preview";
import { loadDemoScene } from "@/app/lib/load-demo-scene";

export default async function PreviewPage() {
  const demoScene = await loadDemoScene();

  if (!demoScene.manifest) {
    return (
      <main className="shell">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">Compilation failed</p>
            <h1>Scene fixture failed deterministic validation.</h1>
            <p className="lede">
              The preview shell only renders compiled manifests. Resolve the validator
              issues below before trying to assemble the world in the client runtime.
            </p>
          </div>
        </section>

        <section className="workspace workspace-single">
          <aside className="debug-card">
            <DebugPanel issues={demoScene.issues} />
          </aside>
        </section>
      </main>
    );
  }

  return (
    <main className="shell">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Preview shell</p>
          <h1>Compiled scene manifest, rendered deterministically.</h1>
          <p className="lede">
            This browser app proves the engine boundary. A constrained JSON scene draft
            is validated, compiled into a runtime manifest, and rendered from reusable
            preview components instead of arbitrary model-written code.
          </p>
        </div>
        <div className="hero-badge">
          <span>Scene ID</span>
          <strong>{demoScene.manifest.scene_id}</strong>
        </div>
      </section>

      <section className="workspace">
        <div className="viewport-card">
          <ScenePreview manifest={demoScene.manifest} />
        </div>
        <aside className="debug-card">
          <DebugPanel manifest={demoScene.manifest} issues={demoScene.issues} />
        </aside>
      </section>
    </main>
  );
}
