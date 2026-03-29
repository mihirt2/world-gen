'use client';

import type { VisualViewCapture } from '@world-gen/scene-schema';

function sanitizeSegment(value: string, fallback: string): string {
  const sanitized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);

  return sanitized || fallback;
}

function triggerDownload(filename: string, blob: Blob) {
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function downloadSceneCaptures(
  sceneId: string,
  captures: VisualViewCapture[],
  source: string,
  passIndex: number,
) {
  return;

  const scene = sanitizeSegment(sceneId, 'scene');
  const sourceName = sanitizeSegment(source, 'capture');
  const prefix = `${scene}-${sourceName}-pass-${String(passIndex).padStart(2, '0')}`;

  for (const capture of captures) {
    const bytes = Uint8Array.from(atob(capture.image_base64), (char) => char.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'image/png' });
    const viewId = sanitizeSegment(capture.view_id, 'view');
    triggerDownload(`${prefix}-${viewId}.png`, blob);
    await sleep(250);
  }

  const metadata = {
    saved_at: new Date().toISOString(),
    scene_id: sceneId,
    source,
    pass_index: passIndex,
    screenshot_count: captures.length,
    screenshots: captures.map((capture) => ({
      view_id: capture.view_id,
      yaw_deg: capture.yaw_deg,
      pitch_deg: capture.pitch_deg,
      distance: capture.distance,
    })),
  };

  triggerDownload(
    `${prefix}-metadata.json`,
    new Blob([JSON.stringify(metadata, null, 2)], { type: 'application/json' }),
  );
  await sleep(150);
}
