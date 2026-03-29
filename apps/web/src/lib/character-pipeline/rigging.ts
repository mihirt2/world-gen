import type { GeneratedCharacterPrompt, GeneratedMeshAsset, RiggingResult, RiggingStrategy } from './types';

function getAutorigServiceUrl(): string | null {
  return process.env.AUTO_RIG_SERVICE_URL?.replace(/\/+$/, '') ?? null;
}

export async function rigCharacterMesh(
  mesh: GeneratedMeshAsset | undefined,
  prompt: GeneratedCharacterPrompt,
  strategy: RiggingStrategy
): Promise<RiggingResult> {
  if (!mesh?.glbUrl) {
    return {
      strategy,
      status: 'not_configured',
      notes: ['No GLB URL is available yet, so rigging cannot begin.'],
    };
  }

  if (strategy === 'mixamo_manual') {
    return {
      strategy,
      status: 'pending_manual',
      riggedGlbUrl: mesh.glbUrl,
      notes: [
        'Upload the generated GLB to Mixamo manually.',
        `Recommended animation pass list: ${prompt.animationPlan.join(', ')}.`,
        'Download the rigged GLB or FBX variants for runtime integration.',
      ],
    };
  }

  const serviceUrl = getAutorigServiceUrl();
  if (!serviceUrl) {
    return {
      strategy,
      status: 'not_configured',
      riggedGlbUrl: mesh.glbUrl,
      notes: ['AUTO_RIG_SERVICE_URL is not set for the http_autorig strategy.'],
    };
  }

  const response = await fetch(`${serviceUrl}/rig`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      glbUrl: mesh.glbUrl,
      animationPlan: prompt.animationPlan,
    }),
  });

  if (!response.ok) {
    throw new Error(`Auto-rig service failed: ${response.status}`);
  }

  const payload = (await response.json()) as { riggedGlbUrl?: string; notes?: string[] };
  return {
    strategy,
    status: payload.riggedGlbUrl ? 'completed' : 'not_configured',
    riggedGlbUrl: payload.riggedGlbUrl ?? mesh.glbUrl,
    notes: payload.notes ?? [],
  };
}
