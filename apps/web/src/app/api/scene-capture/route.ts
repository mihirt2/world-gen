import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { NextRequest, NextResponse } from 'next/server';
import type { CompiledSceneManifest, VisualViewCapture } from '@world-gen/scene-schema';

const DEFAULT_CAPTURE_DIR = path.join(process.cwd(), '.scene-captures');

type SceneCaptureBody = {
  manifest?: CompiledSceneManifest;
  screenshots?: VisualViewCapture[];
  original_prompt?: string;
  pass_index?: number;
  source?: string;
};

function sanitizePathSegment(value: string, fallback: string): string {
  const sanitized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);

  return sanitized || fallback;
}

function resolveCaptureDir(): string {
  return process.env.VLLM_CAPTURE_DIR?.trim() || DEFAULT_CAPTURE_DIR;
}

async function persistScreenshots(
  manifest: CompiledSceneManifest,
  originalPrompt: string,
  screenshots: VisualViewCapture[],
  passIndex: number,
  source: string,
): Promise<string[]> {
  const sceneDirName = sanitizePathSegment(manifest.scene_id, 'scene');
  const sourceDirName = sanitizePathSegment(source, 'runtime');
  const passDirName = `${sourceDirName}-pass-${String(passIndex).padStart(2, '0')}`;
  const baseDir = path.join(resolveCaptureDir(), sceneDirName, passDirName);

  await mkdir(baseDir, { recursive: true });

  const metadata = {
    saved_at: new Date().toISOString(),
    scene_id: manifest.scene_id,
    world_family: manifest.world_family,
    pass_index: passIndex,
    source,
    original_prompt: originalPrompt,
    screenshot_count: screenshots.length,
    screenshots: screenshots.map((shot) => ({
      view_id: shot.view_id,
      yaw_deg: shot.yaw_deg,
      pitch_deg: shot.pitch_deg,
      distance: shot.distance,
      file_name: `${sanitizePathSegment(shot.view_id, 'view')}.png`,
    })),
  };

  await writeFile(
    path.join(baseDir, 'metadata.json'),
    JSON.stringify(metadata, null, 2),
    'utf8',
  );

  const savedPaths = await Promise.all(
    screenshots.map(async (shot) => {
      const filePath = path.join(baseDir, `${sanitizePathSegment(shot.view_id, 'view')}.png`);
      await writeFile(filePath, Buffer.from(shot.image_base64, 'base64'));
      return filePath;
    }),
  );

  return savedPaths;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: SceneCaptureBody;

  try {
    body = await request.json() as SceneCaptureBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 });
  }

  if (!body.manifest || !Array.isArray(body.screenshots) || body.screenshots.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'manifest and screenshots are required.' },
      { status: 400 },
    );
  }

  try {
    const savedPaths = await persistScreenshots(
      body.manifest,
      body.original_prompt ?? '',
      body.screenshots,
      body.pass_index ?? 1,
      body.source ?? 'runtime',
    );

    console.info('[scene-capture] screenshots-saved', {
      captureDir: resolveCaptureDir(),
      source: body.source ?? 'runtime',
      passIndex: body.pass_index ?? 1,
      count: savedPaths.length,
      files: savedPaths,
    });

    return NextResponse.json({
      ok: true,
      saved_count: savedPaths.length,
      files: savedPaths,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[scene-capture] failed to save screenshots', { message });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
