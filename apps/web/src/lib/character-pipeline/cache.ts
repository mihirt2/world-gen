import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  CharacterInput,
  CharacterPipelineResult,
  FacialRiggingResult,
  GeneratedCharacterPrompt,
  GeneratedMeshAsset,
  RiggingResult,
} from './types';

interface CharacterPipelineCacheEntry {
  canonicalName: string;
  normalizedName: string;
  normalizedDescription: string;
  aliases: string[];
  updatedAt: number;
  design2d?: CharacterPipelineResult['design2d'];
  mesh3d?: GeneratedMeshAsset;
  facialRigging?: FacialRiggingResult;
  rigging?: RiggingResult;
}

interface CharacterPipelineCacheStore {
  version: 1;
  entries: CharacterPipelineCacheEntry[];
}

export interface CharacterPipelineCacheEntrySnapshot {
  canonicalName: string;
  normalizedName: string;
  normalizedDescription: string;
  aliases: string[];
  updatedAt: number;
  design2d?: CharacterPipelineResult['design2d'];
  mesh3d?: GeneratedMeshAsset;
  facialRigging?: FacialRiggingResult;
  rigging?: RiggingResult;
}

export interface CharacterPipelineCacheMatch {
  entry: CharacterPipelineCacheEntrySnapshot;
  similarity: number;
  matchedName: string;
}

const CACHE_FILE_NAME = 'character-pipeline-cache.json';
const DEFAULT_STORE: CharacterPipelineCacheStore = { version: 1, entries: [] };

function getCacheDir(): string {
  const cwd = process.cwd();
  const appRelative = path.join(cwd, 'apps', 'web', '.cache');
  if (cwd.endsWith(path.join('apps', 'web'))) {
    return path.join(cwd, '.cache');
  }
  return appRelative;
}

function getCacheFilePath(): string {
  return path.join(getCacheDir(), CACHE_FILE_NAME);
}

export function normalizeCharacterName(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(the|a|an)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function deriveInputNameCandidates(input: CharacterInput): string[] {
  const raw = [input.preferredName, input.description]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .map((value) => value.trim());

  const candidates = new Set<string>();
  for (const value of raw) {
    candidates.add(value);

    const quoted = value.match(/["“](.+?)["”]/)?.[1]?.trim();
    if (quoted) candidates.add(quoted);

    const fromSplit = value.split(/\s+from\s+/i)[0]?.trim();
    if (fromSplit && fromSplit.length <= 60) candidates.add(fromSplit);

    const commaSplit = value.split(',')[0]?.trim();
    if (commaSplit && commaSplit.length <= 60) candidates.add(commaSplit);

    const sentenceSplit = value.split(/[.!?\n]/)[0]?.trim();
    if (sentenceSplit && sentenceSplit.length <= 60) candidates.add(sentenceSplit);
  }

  return [...candidates].filter((value) => value.length > 0);
}

function normalizeDescription(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshteinDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix = Array.from({ length: rows }, () => Array<number>(cols).fill(0));

  for (let i = 0; i < rows; i += 1) matrix[i][0] = i;
  for (let j = 0; j < cols; j += 1) matrix[0][j] = j;

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }

  return matrix[rows - 1][cols - 1];
}

function jaccardTokenSimilarity(a: string, b: string): number {
  const aTokens = new Set(a.split(' ').filter(Boolean));
  const bTokens = new Set(b.split(' ').filter(Boolean));
  if (aTokens.size === 0 || bTokens.size === 0) return 0;

  let intersection = 0;
  for (const token of aTokens) {
    if (bTokens.has(token)) intersection += 1;
  }
  const union = new Set([...aTokens, ...bTokens]).size;
  return union === 0 ? 0 : intersection / union;
}

function characterNameSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.96;

  const editScore = 1 - levenshteinDistance(a, b) / Math.max(a.length, b.length);
  const tokenScore = jaccardTokenSimilarity(a, b);
  return Math.max(editScore, tokenScore);
}

function isStrongEnoughMatch(similarity: number): boolean {
  return similarity >= 0.88;
}

async function loadCacheStore(): Promise<CharacterPipelineCacheStore> {
  try {
    const raw = await readFile(getCacheFilePath(), 'utf8');
    const parsed = JSON.parse(raw) as Partial<CharacterPipelineCacheStore>;
    if (!parsed || !Array.isArray(parsed.entries)) {
      return DEFAULT_STORE;
    }
    return {
      version: 1,
      entries: parsed.entries.filter(
        (entry): entry is CharacterPipelineCacheEntry =>
          Boolean(
            entry &&
              typeof entry.canonicalName === 'string' &&
              typeof entry.normalizedName === 'string' &&
              typeof entry.normalizedDescription === 'string' &&
              Array.isArray(entry.aliases)
          )
      ),
    };
  } catch {
    return DEFAULT_STORE;
  }
}

function cloneCacheEntry(entry: CharacterPipelineCacheEntry): CharacterPipelineCacheEntrySnapshot {
  return JSON.parse(JSON.stringify(entry)) as CharacterPipelineCacheEntrySnapshot;
}

async function saveCacheStore(store: CharacterPipelineCacheStore): Promise<void> {
  const cacheDir = getCacheDir();
  await mkdir(cacheDir, { recursive: true });
  await writeFile(getCacheFilePath(), JSON.stringify(store, null, 2), 'utf8');
}

export async function findCachedCharacterPipelineResult(
  input: CharacterInput
): Promise<CharacterPipelineCacheMatch | null> {
  const store = await loadCacheStore();
  const candidates = deriveInputNameCandidates(input)
    .map(normalizeCharacterName)
    .filter(Boolean);
  const normalizedDescription = normalizeDescription(input.description);

  if (candidates.length === 0 && !normalizedDescription) {
    return null;
  }

  for (const entry of store.entries) {
    if (normalizedDescription && entry.normalizedDescription === normalizedDescription) {
      return {
        entry: cloneCacheEntry(entry),
        similarity: 1,
        matchedName: entry.canonicalName,
      };
    }
  }

  let best: CharacterPipelineCacheMatch | null = null;
  for (const entry of store.entries) {
    const allowFuzzyNameMatch =
      normalizedDescription.length > 0 && normalizedDescription.length <= 80;
    if (!allowFuzzyNameMatch) {
      continue;
    }

    const comparableNames = [entry.normalizedName, ...entry.aliases.map(normalizeCharacterName)].filter(Boolean);
    for (const candidate of candidates) {
      for (const comparableName of comparableNames) {
        const similarity = characterNameSimilarity(candidate, comparableName);
        if (!isStrongEnoughMatch(similarity)) continue;

        if (!best || similarity > best.similarity) {
          best = {
            entry: cloneCacheEntry(entry),
            similarity,
            matchedName: comparableName,
          };
        }
      }
    }
  }

  return best;
}

export async function overwriteCachedCharacterPipelineEntry(
  updatedEntry: CharacterPipelineCacheEntrySnapshot
): Promise<void> {
  const store = await loadCacheStore();
  const nextEntries = store.entries.filter(
    (entry) => entry.normalizedName !== updatedEntry.normalizedName
  );
  nextEntries.push(JSON.parse(JSON.stringify(updatedEntry)) as CharacterPipelineCacheEntry);
  await saveCacheStore({
    version: 1,
    entries: nextEntries.slice(-100),
  });
}

export async function saveCharacterPipelineResultToCache(
  input: CharacterInput,
  prompt: GeneratedCharacterPrompt,
  result: Pick<CharacterPipelineResult, 'design2d' | 'mesh3d' | 'facialRigging' | 'rigging'>
): Promise<void> {
  if (!result.mesh3d?.glbUrl && !result.facialRigging?.riggedGlbUrl && !result.rigging?.riggedGlbUrl) {
    return;
  }

  const store = await loadCacheStore();
  const aliases = Array.from(
    new Set([
      ...deriveInputNameCandidates(input),
      prompt.displayName,
      input.preferredName,
    ].filter((value): value is string => typeof value === 'string' && value.trim().length > 0))
  );

  const normalizedName = normalizeCharacterName(prompt.displayName || input.preferredName || input.description);
  const nextEntry: CharacterPipelineCacheEntry = {
    canonicalName: prompt.displayName,
    normalizedName,
    normalizedDescription: normalizeDescription(input.description),
    aliases,
    updatedAt: Date.now(),
    design2d: result.design2d,
    mesh3d: result.mesh3d,
    facialRigging: result.facialRigging,
    rigging: result.rigging,
  };

  const nextEntries = store.entries.filter((entry) => entry.normalizedName !== normalizedName);
  nextEntries.push(nextEntry);
  await saveCacheStore({
    version: 1,
    entries: nextEntries.slice(-100),
  });
}
