import { facialRigCharacterMesh } from './facialRigging';
import {
  findCachedCharacterPipelineResult,
  overwriteCachedCharacterPipelineEntry,
  saveCharacterPipelineResultToCache,
} from './cache';
import { generateCharacterDesignWithFal } from './fal';
import { convertCharacterImageTo3D } from './meshy';
import { generateCharacterPrompts } from './promptGenerator';
import { rigCharacterMesh } from './rigging';
import type {
  CharacterInput,
  CharacterPipelineOptions,
  CharacterPipelineResult,
  FacialRiggingResult,
} from './types';

function isExpiredSignedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const expiresRaw = parsed.searchParams.get('Expires');
    if (!expiresRaw) return false;

    const expiresUnix = Number(expiresRaw);
    if (!Number.isFinite(expiresUnix)) return false;

    return Date.now() >= expiresUnix * 1000;
  } catch {
    return false;
  }
}

function isLocalServiceUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

async function isLocalUrlReachable(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      cache: 'no-store',
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function sanitizeCachedResult(
  cached: Awaited<ReturnType<typeof findCachedCharacterPipelineResult>>
) {
  if (!cached) return null;

  const entry = cached.entry;
  let changed = false;

  if (entry.mesh3d?.glbUrl && isExpiredSignedUrl(entry.mesh3d.glbUrl)) {
    entry.mesh3d = undefined;
    changed = true;
  }

  if (entry.rigging?.riggedGlbUrl && isExpiredSignedUrl(entry.rigging.riggedGlbUrl)) {
    entry.rigging = {
      ...entry.rigging,
      riggedGlbUrl: undefined,
      status: 'not_configured',
      notes: [...entry.rigging.notes, 'Cached body-rig URL expired and was discarded.'],
    };
    changed = true;
  }

  if (entry.facialRigging?.riggedGlbUrl) {
    const facialRigUrl = entry.facialRigging.riggedGlbUrl;
    const shouldDiscard =
      isExpiredSignedUrl(facialRigUrl) ||
      (isLocalServiceUrl(facialRigUrl) && !(await isLocalUrlReachable(facialRigUrl)));

    if (shouldDiscard) {
      entry.facialRigging = {
        ...entry.facialRigging,
        riggedGlbUrl: undefined,
        status: 'failed',
        notes: [
          ...entry.facialRigging.notes,
          isExpiredSignedUrl(facialRigUrl)
            ? 'Cached facial-rig URL expired and was discarded.'
            : 'Cached facial-rig URL pointed at a local service output that is no longer reachable.',
        ],
      };
      changed = true;
    }
  }

  if (changed) {
    await overwriteCachedCharacterPipelineEntry(entry);
  }

  return {
    ...cached,
    entry,
  };
}

function logSignedUrlExpiry(label: string, url: string | undefined, requestId: string): void {
  if (!url) return;

  try {
    const parsed = new URL(url);
    const expiresRaw = parsed.searchParams.get('Expires');
    if (!expiresRaw) return;

    const expiresUnix = Number(expiresRaw);
    if (!Number.isFinite(expiresUnix)) return;

    console.info('[character-pipeline] signed asset expiry', {
      requestId,
      stage: label,
      expiresUnix,
      expiresIsoUtc: new Date(expiresUnix * 1000).toISOString(),
      host: parsed.host,
    });
  } catch {
    // Ignore malformed URLs; expiry logging is best-effort only.
  }
}

export async function runCharacterGenerationPipeline(
  inputs: CharacterInput[],
  options: CharacterPipelineOptions = {}
): Promise<CharacterPipelineResult[]> {
  const prompts = await generateCharacterPrompts(inputs);

  return Promise.all(
    prompts.map(async (prompt, index) => {
      const input = inputs[index];
      const cached = await sanitizeCachedResult(await findCachedCharacterPipelineResult(input));
      if (cached) {
        let facialRigging =
          cached.entry.facialRigging ?? {
            strategy: 'none',
            status: 'not_configured' as const,
            notes: ['No cached facial-rigging result was stored for this character.'],
          };

        if (
          cached.entry.mesh3d?.glbUrl &&
          options.facialRiggingStrategy !== 'none' &&
          facialRigging.status !== 'completed'
        ) {
          console.info('[character-pipeline] upgrading cached mesh through facial rigging', {
            requestId: prompt.requestId,
            displayName: prompt.displayName,
            previousStatus: facialRigging.status,
          });
          try {
            facialRigging = await facialRigCharacterMesh(
              cached.entry.mesh3d,
              prompt,
              options.facialRiggingStrategy ?? 'http_facial_rig'
            );
            await saveCharacterPipelineResultToCache(input, prompt, {
              design2d: cached.entry.design2d,
              mesh3d: cached.entry.mesh3d,
              facialRigging,
              rigging:
                cached.entry.rigging ?? {
                  strategy: options.riggingStrategy ?? 'mixamo_manual',
                  status: 'not_configured',
                  notes: ['No cached body-rigging result was stored for this character.'],
                },
            });
          } catch (error) {
            console.warn('[character-pipeline] Cached facial rigging upgrade failed:', error);
            facialRigging = {
              strategy: options.facialRiggingStrategy ?? 'http_facial_rig',
              status: 'failed',
              notes: [error instanceof Error ? error.message : String(error)],
            };
          }
        }

        logSignedUrlExpiry('cached_mesh3d', cached.entry.mesh3d?.glbUrl, prompt.requestId);
        logSignedUrlExpiry('cached_facial_rig', facialRigging.riggedGlbUrl, prompt.requestId);
        logSignedUrlExpiry('cached_rigging', cached.entry.rigging?.riggedGlbUrl, prompt.requestId);
        console.info('[character-pipeline] cache hit', {
          requestId: prompt.requestId,
          displayName: prompt.displayName,
          matchedName: cached.entry.canonicalName,
          similarity: Number(cached.similarity.toFixed(3)),
        });
        return {
          requestId: prompt.requestId,
          prompt,
          design2d: cached.entry.design2d,
          mesh3d: cached.entry.mesh3d,
          facialRigging,
          rigging:
            cached.entry.rigging ?? {
              strategy: options.riggingStrategy ?? 'mixamo_manual',
              status: 'not_configured',
              notes: ['No cached body-rigging result was stored for this character.'],
            },
          cache: {
            hit: true,
            matchedName: cached.entry.canonicalName,
            similarity: cached.similarity,
          },
        };
      }

      let design2d;
      let mesh3d;
      const stageErrors: CharacterPipelineResult['stageErrors'] = {};

      try {
        design2d = await generateCharacterDesignWithFal(
          prompt,
          options.falModel,
          options.pollIntervalMs,
          options.maxPollAttempts
        );
      } catch (error) {
        console.warn('[character-pipeline] fal image stage failed:', error);
        stageErrors.fal = error instanceof Error ? error.message : String(error);
      }

      if (design2d) {
        try {
          mesh3d = await convertCharacterImageTo3D(
            design2d,
            options.pollIntervalMs,
            options.maxPollAttempts
          );
        } catch (error) {
          console.warn('[character-pipeline] Meshy stage failed:', error);
          stageErrors.meshy = error instanceof Error ? error.message : String(error);
        }
      }

      let facialRigging: FacialRiggingResult;
      try {
        facialRigging = await facialRigCharacterMesh(
          mesh3d,
          prompt,
          options.facialRiggingStrategy ?? 'http_facial_rig'
        );
      } catch (error) {
        console.warn('[character-pipeline] Facial rigging stage failed:', error);
        stageErrors.facialRigging = error instanceof Error ? error.message : String(error);
        facialRigging = {
          strategy: options.facialRiggingStrategy ?? 'http_facial_rig',
          status: 'failed',
          notes: [stageErrors.facialRigging],
        };
      }

      let rigging;
      try {
        rigging = await rigCharacterMesh(
          mesh3d,
          prompt,
          options.riggingStrategy ?? 'mixamo_manual'
        );
      } catch (error) {
        console.warn('[character-pipeline] Rigging stage failed:', error);
        stageErrors.rigging = error instanceof Error ? error.message : String(error);
        throw error;
      }

      const result: CharacterPipelineResult = {
        requestId: prompt.requestId,
        prompt,
        design2d,
        mesh3d,
        facialRigging,
        rigging,
        cache: { hit: false },
        stageErrors: Object.keys(stageErrors).length > 0 ? stageErrors : undefined,
      };

      logSignedUrlExpiry('meshy', result.mesh3d?.glbUrl, prompt.requestId);
      logSignedUrlExpiry('facial_rig', result.facialRigging.riggedGlbUrl, prompt.requestId);
      logSignedUrlExpiry('rigging', result.rigging.riggedGlbUrl, prompt.requestId);

      await saveCharacterPipelineResultToCache(input, prompt, result);
      return result;
    })
  );
}
