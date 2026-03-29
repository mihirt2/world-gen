import type { GeneratedImageAsset, GeneratedMeshAsset } from './types';

const MESHY_API_BASE = 'https://api.meshy.ai/openapi/v1';

interface MeshyCreateTaskResponse {
  result?: string;
}

interface MeshyImageTo3DTask {
  id: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'SUCCEEDED' | 'FAILED' | 'CANCELED';
  model_urls?: {
    glb?: string;
    fbx?: string;
    obj?: string;
  };
  thumbnail_url?: string;
  task_error?: {
    message?: string;
  };
}

function getMeshyApiKey(): string {
  const apiKey = process.env.MESHY_API_KEY;
  if (!apiKey) {
    throw new Error('MESHY_API_KEY is not set');
  }
  return apiKey;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function convertCharacterImageTo3D(
  design: GeneratedImageAsset,
  pollIntervalMs = 4000,
  maxPollAttempts = 60
): Promise<GeneratedMeshAsset> {
  const apiKey = getMeshyApiKey();

  const createResponse = await fetch(`${MESHY_API_BASE}/image-to-3d`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      image_url: design.imageUrl,
      enable_pbr: true,
      should_remesh: true,
      should_texture: true,
      save_pre_remeshed_model: true,
    }),
  });

  if (!createResponse.ok) {
    throw new Error(`Meshy image-to-3d task creation failed: ${createResponse.status}`);
  }

  const createPayload = (await createResponse.json()) as MeshyCreateTaskResponse;
  const taskId = createPayload.result;
  if (!taskId) {
    throw new Error('Meshy image-to-3d task creation did not return a task id');
  }

  for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
    await sleep(pollIntervalMs);

    const taskResponse = await fetch(`${MESHY_API_BASE}/image-to-3d/${taskId}`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });

    if (!taskResponse.ok) {
      throw new Error(`Meshy image-to-3d polling failed: ${taskResponse.status}`);
    }

    const task = (await taskResponse.json()) as MeshyImageTo3DTask;

    if (task.status === 'SUCCEEDED') {
      const glbUrl = task.model_urls?.glb;
      if (!glbUrl) {
        throw new Error('Meshy completed without a GLB URL');
      }

      return {
        jobId: task.id,
        glbUrl,
        meshUrl: glbUrl,
        previewUrl: task.thumbnail_url,
        provider: 'meshy',
      };
    }

    if (task.status === 'FAILED' || task.status === 'CANCELED') {
      throw new Error(task.task_error?.message || `Meshy task ${task.status}`);
    }
  }

  throw new Error('Meshy image-to-3d task timed out');
}
