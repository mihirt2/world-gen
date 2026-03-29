import type { GeneratedImageAsset, GeneratedMeshAsset } from './types';

interface TrellisServiceResponse {
  jobId?: string;
  glbUrl?: string;
  meshUrl?: string;
  previewUrl?: string;
}

function getTrellisServiceUrl(): string {
  const url = process.env.TRELLIS_SERVICE_URL;
  if (!url) {
    throw new Error('TRELLIS_SERVICE_URL is not set');
  }
  return url.replace(/\/+$/, '');
}

export async function convertCharacterImageTo3D(
  design: GeneratedImageAsset
): Promise<GeneratedMeshAsset> {
  const serviceUrl = getTrellisServiceUrl();
  let response: Response;
  try {
    response = await fetch(`${serviceUrl}/image-to-3d`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        imageUrl: design.imageUrl,
        outputFormat: 'glb',
      }),
    });
  } catch (error) {
    throw new Error(
      `Trellis service is not reachable at ${serviceUrl}. Start the self-hosted Linux GPU service or update TRELLIS_SERVICE_URL.`
    );
  }

  if (!response.ok) {
    throw new Error(`Trellis service failed: ${response.status}`);
  }

  const payload = (await response.json()) as TrellisServiceResponse;
  return {
    jobId: payload.jobId,
    glbUrl: payload.glbUrl,
    meshUrl: payload.meshUrl,
    previewUrl: payload.previewUrl,
    provider: 'meshy',
  };
}
