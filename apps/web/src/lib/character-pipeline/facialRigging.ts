import type { FacialRiggingResult, FacialRiggingStrategy, GeneratedCharacterPrompt, GeneratedMeshAsset } from './types';

function getFacialRigServiceUrl(): string | null {
  return process.env.FACIAL_RIG_SERVICE_URL?.replace(/\/+$/, '') ?? null;
}

export async function facialRigCharacterMesh(
  mesh: GeneratedMeshAsset | undefined,
  prompt: GeneratedCharacterPrompt,
  strategy: FacialRiggingStrategy
): Promise<FacialRiggingResult> {
  if (!mesh?.glbUrl) {
    return {
      strategy,
      status: 'not_configured',
      notes: ['No GLB URL is available yet, so facial rigging cannot begin.'],
    };
  }

  if (strategy === 'none') {
    return {
      strategy,
      status: 'not_configured',
      notes: ['Facial rigging is disabled for this pipeline run.'],
    };
  }

  const serviceUrl = getFacialRigServiceUrl();
  if (!serviceUrl) {
    return {
      strategy,
      status: 'not_configured',
      notes: ['FACIAL_RIG_SERVICE_URL is not set for the http_facial_rig strategy.'],
    };
  }

  const response = await fetch(`${serviceUrl}/facial-rig`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      glbUrl: mesh.glbUrl,
      previewUrl: mesh.previewUrl,
      requestId: prompt.requestId,
      displayName: prompt.displayName,
      contentSummary: prompt.contentSummary,
      systemPrompt: prompt.systemPrompt,
      animationPlan: prompt.animationPlan,
      requiredMorphTargets: [
        'jawOpen',
        'mouthFunnel',
        'mouthPucker',
        'mouthSmileLeft',
        'mouthSmileRight',
        'mouthFrownLeft',
        'mouthFrownRight',
        'mouthUpperUpLeft',
        'mouthUpperUpRight',
        'mouthLowerDownLeft',
        'mouthLowerDownRight',
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Facial-rig service failed: ${response.status}`);
  }

  const payload = (await response.json()) as {
    riggedGlbUrl?: string;
    notes?: string[];
  };

  if (!payload.riggedGlbUrl) {
    return {
      strategy,
      status: 'failed',
      notes: payload.notes ?? ['Facial-rig service completed without returning a GLB URL.'],
    };
  }

  return {
    strategy,
    status: 'completed',
    riggedGlbUrl: payload.riggedGlbUrl,
    notes: payload.notes ?? [],
  };
}
