import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';
import { createLogger } from '../src/logger.js';
import { SpawnCommandRunner } from '../src/conversion/runner.js';
import { processFacialRigRequest } from '../src/pipeline.js';
import { buildDeterministicPaths } from '../src/paths.js';
import { inspectMorphTargets } from '../src/morph/inspect.js';
import { normalizeMorphTargets } from '../src/morph/normalize.js';
import { classifyMorphRig } from '../src/morph/classify.js';

interface CacheEntry {
  canonicalName: string;
  normalizedName: string;
  aliases?: string[];
  mesh3d?: {
    glbUrl?: string;
    previewUrl?: string;
  };
}

interface CacheStore {
  entries?: CacheEntry[];
}

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(the|a|an)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveCacheFile(): string {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, '..', '..', '..', '..');
  return path.join(repoRoot, 'apps', 'web', '.cache', 'character-pipeline-cache.json');
}

async function loadCachedCharacter(name: string): Promise<CacheEntry> {
  const raw = await readFile(resolveCacheFile(), 'utf8');
  const store = JSON.parse(raw) as CacheStore;
  const wanted = normalizeName(name);

  const match = (store.entries ?? []).find((entry) => {
    const candidates = [
      entry.canonicalName,
      entry.normalizedName,
      ...(entry.aliases ?? []),
    ].filter((value): value is string => typeof value === 'string' && value.trim().length > 0);

    return candidates.some((candidate) => normalizeName(candidate) === wanted);
  });

  if (!match) {
    throw new Error(`No cached character found for "${name}" in ${resolveCacheFile()}`);
  }

  if (!match.mesh3d?.glbUrl) {
    throw new Error(`Cached character "${match.canonicalName}" has no cached Meshy GLB URL.`);
  }

  return match;
}

async function main() {
  const characterName = process.argv.slice(2).join(' ').trim() || 'Harry Potter';
  const cached = await loadCachedCharacter(characterName);
  const config = loadConfig();
  const logger = createLogger();
  const runner = new SpawnCommandRunner();

  console.log(
    `[facial-rig cached-test] Using cache entry canonicalName="${cached.canonicalName}" glbUrl="${cached.mesh3d?.glbUrl}"`
  );

  const request = {
    glbUrl: cached.mesh3d!.glbUrl!,
    previewUrl: cached.mesh3d?.previewUrl,
    requestId: `cached-${normalizeName(cached.canonicalName).replace(/\s+/g, '-')}`,
    displayName: cached.canonicalName,
    contentSummary: `Cached generated mesh test for ${cached.canonicalName}.`,
    systemPrompt: `Validate that ${cached.canonicalName} can be upgraded to a speech-ready facial rig.`,
    animationPlan: ['idle breathing', 'talk calm'],
    requiredMorphTargets: [
      'jawOpen',
      'mouthFunnel',
      'mouthPucker',
      'mouthSmileLeft',
      'mouthSmileRight',
    ],
  };

  const response = await processFacialRigRequest(request, config, runner, logger);
  console.log('[facial-rig cached-test] service response');
  console.log(JSON.stringify(response, null, 2));

  if (!response.riggedGlbUrl) {
    throw new Error('Facial rigging did not return a riggedGlbUrl.');
  }

  const paths = buildDeterministicPaths(config.outputDir, config.tempDir, request.requestId, request.glbUrl);
  const inspection = await inspectMorphTargets(paths.finalGlbPath);
  const normalized = normalizeMorphTargets(inspection.discoveredMorphTargets, request.requiredMorphTargets);
  const classification = classifyMorphRig(normalized);

  console.log('[facial-rig cached-test] morph inspection');
  console.log(
    JSON.stringify(
      {
        discoveredMorphTargets: inspection.discoveredMorphTargets,
        foundCanonicalNames: normalized.foundCanonicalNames,
        missingCanonicalNames: normalized.missingCanonicalNames,
        tier: classification.tier,
        notes: classification.notes,
        outputGlbPath: paths.finalGlbPath,
      },
      null,
      2
    )
  );
}

void main();
