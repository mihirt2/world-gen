import { readFile } from "node:fs/promises";
import path from "node:path";

import { parseSceneSpecDraft, type CompiledSceneManifest, type ValidationIssue } from "@world-gen/scene-schema";
import { compileScene } from "@world-gen/world-engine";

interface DemoSceneResult {
  manifest: CompiledSceneManifest | null;
  issues: ValidationIssue[];
}

export async function loadDemoScene(): Promise<DemoSceneResult> {
  const scenePath = path.resolve(process.cwd(), "../../content/scenes/moonlit-forest-v0.json");
  const rawScene = await readFile(scenePath, "utf8");
  const draft = parseSceneSpecDraft(JSON.parse(rawScene));
  const compileResult = compileScene(draft);

  if (!compileResult.ok) {
    return {
      manifest: null,
      issues: compileResult.issues,
    };
  }

  return {
    manifest: compileResult.manifest,
    issues: compileResult.issues,
  };
}

