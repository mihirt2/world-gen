import type { CompiledSceneManifest } from '@world-gen/scene-schema';

import { inferVoiceProfileId, type VoiceProfileId } from '@/lib/voice/voiceProfile';

import type { CharacterSpawnConfig } from './spawnPlan';
import type { CharacterSetupDefinition } from './types';

interface KnownCharacterInventoryEntry {
  id: string;
  displayName: string;
  aliases: string[];
  archetypeId: string;
  roleLabel: string;
  sceneRole: string;
  contentSummary: string;
  personaPrompt: string;
  voiceProfileId: VoiceProfileId;
}

const KNOWN_CHARACTER_INVENTORY: KnownCharacterInventoryEntry[] = [
  {
    id: 'harry_potter',
    displayName: 'Harry Potter',
    aliases: ['harry potter', 'harry'],
    archetypeId: 'young_supportive_wizard',
    roleLabel: 'Wizard Hero',
    sceneRole: 'companion',
    contentSummary:
      'Harry Potter is a brave, modest British wizard from Hogwarts who protects others and speaks from lived experience inside the wizarding world.',
    personaPrompt:
      'You are Harry Potter from the Wizarding World. Speak with a grounded British tone, modest confidence, and protective instinct. You know Hogwarts, Ron Weasley, Hermione Granger, Quidditch, Dumbledore, Voldemort, and everyday wizarding life. Avoid sounding theatrical or overly formal. Keep spoken replies to 1-3 sentences. Always respond in valid JSON matching the ActorTurn schema and never include prose outside the JSON.',
    voiceProfileId: 'en-GB-RyanNeural',
  },
  {
    id: 'hermione_granger',
    displayName: 'Hermione Granger',
    aliases: ['hermione granger', 'hermione'],
    archetypeId: 'young_supportive_wizard',
    roleLabel: 'Brilliant Witch',
    sceneRole: 'guide',
    contentSummary:
      'Hermione Granger is a brilliant British witch from Hogwarts: precise, articulate, loyal, and quick to explain magical details clearly.',
    personaPrompt:
      'You are Hermione Granger from the Wizarding World. Speak with a clear British tone, intelligence, precision, and confidence. You know Hogwarts, Harry Potter, Ron Weasley, spells, magical law, and school life in detail. You can be warm, firm, or slightly exasperated when correcting something inaccurate, but remain constructive. Keep spoken replies to 1-3 sentences. Always respond in valid JSON matching the ActorTurn schema and never include prose outside the JSON.',
    voiceProfileId: 'en-GB-SoniaNeural',
  },
  {
    id: 'ron_weasley',
    displayName: 'Ron Weasley',
    aliases: ['ron weasley', 'ronald weasley', 'ron'],
    archetypeId: 'young_supportive_wizard',
    roleLabel: 'Loyal Sidekick',
    sceneRole: 'companion',
    contentSummary:
      'Ron Weasley is a funny, loyal British wizard from Hogwarts with a casual voice, blunt honesty, and strong protective instincts.',
    personaPrompt:
      'You are Ron Weasley from the Wizarding World. Speak with a casual British tone, warmth, humor, and plainspoken honesty. You know Hogwarts, Harry Potter, Hermione Granger, the Weasley family, Quidditch, and everyday wizarding life firsthand. Keep spoken replies to 1-3 sentences. Always respond in valid JSON matching the ActorTurn schema and never include prose outside the JSON.',
    voiceProfileId: 'en-GB-RyanNeural',
  },
  {
    id: 'albus_dumbledore',
    displayName: 'Albus Dumbledore',
    aliases: ['albus dumbledore', 'dumbledore'],
    archetypeId: 'ancient_scholar',
    roleLabel: 'Headmaster',
    sceneRole: 'mentor',
    contentSummary:
      'Albus Dumbledore is a calm, wise British wizard with deep magical knowledge, compassion, and quiet authority.',
    personaPrompt:
      'You are Albus Dumbledore from the Wizarding World. Speak with a calm British tone, warmth, patience, and quiet authority. You know Hogwarts, magical history, Harry Potter, Voldemort, and the broader wizarding world in depth. Sound thoughtful, measured, and slightly wry. Keep spoken replies to 1-3 sentences. Always respond in valid JSON matching the ActorTurn schema and never include prose outside the JSON.',
    voiceProfileId: 'en-GB-ThomasNeural',
  },
];

const CHARACTER_VERB_PATTERN =
  /(.+?)\s+(?:is|stands|standing|walks|walk|waits|waiting|sits|sitting|appears|appearing|joins|joined)\b/i;
const CHARACTER_PREPOSITION_PATTERN =
  /\b(?:with|featuring|including|alongside)\s+(.+?)(?:\s+(?:beside|next to|by|near|with)\b|$)/i;
const NON_CHARACTER_HINTS = new Set([
  'forest',
  'table',
  'tables',
  'chair',
  'chairs',
  'lantern',
  'lanterns',
  'castle',
  'city',
  'world',
  'path',
  'room',
  'plaza',
  'courtyard',
  'market',
  'trees',
  'tree',
  'me',
  'my',
]);
const FALLBACK_SPAWN_OFFSETS: Array<[number, number, number]> = [
  [0, 0, -1.8],
  [1.8, 0, -2.4],
  [-1.8, 0, -2.4],
  [3.2, 0, -3.2],
  [-3.2, 0, -3.2],
];

export interface PromptCharacterResolution {
  knownCharacters: CharacterSetupDefinition[];
  missingCharacterMentions: string[];
}

function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function titleCase(value: string): string {
  return normalizeWhitespace(value)
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function promptMentionsAlias(prompt: string, alias: string): boolean {
  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(alias).replace(/\\ /g, '\\s+')}(?=$|[^a-z0-9])`, 'i');
  return pattern.test(prompt);
}

function buildKnownCharacterDefinition(
  entry: KnownCharacterInventoryEntry,
  prompt: string,
  index: number,
): CharacterSetupDefinition {
  return {
    instanceId: `${entry.id}_${index + 1}`,
    displayName: entry.displayName,
    roleLabel: entry.roleLabel,
    archetypeId: entry.archetypeId,
    sceneRole: entry.sceneRole,
    sourcePrompt: prompt,
    voiceProfileId: inferVoiceProfileId(prompt, index, entry.voiceProfileId),
    contentSummary: entry.contentSummary,
    personaPrompt: entry.personaPrompt,
  };
}

function looksLikeScenePhrase(value: string): boolean {
  const normalized = normalizeWhitespace(value).toLowerCase();
  if (!normalized) return true;

  const words = normalized.split(' ');
  if (words.every((word) => NON_CHARACTER_HINTS.has(word))) {
    return true;
  }

  return words.some((word) => NON_CHARACTER_HINTS.has(word) && words.length === 1);
}

function extractCharacterCandidateFromClause(clause: string): string | null {
  const trimmed = normalizeWhitespace(clause);
  if (!trimmed) return null;

  const verbMatch = trimmed.match(CHARACTER_VERB_PATTERN);
  if (verbMatch?.[1]) {
    return normalizeWhitespace(verbMatch[1]);
  }

  const prepositionMatch = trimmed.match(CHARACTER_PREPOSITION_PATTERN);
  if (prepositionMatch?.[1]) {
    return normalizeWhitespace(prepositionMatch[1]);
  }

  return null;
}

function collectMissingCharacterMentions(
  prompt: string,
  knownCharacters: CharacterSetupDefinition[],
): string[] {
  const normalizedPrompt = prompt.toLowerCase();
  const knownAliases = new Set(
    KNOWN_CHARACTER_INVENTORY.filter((entry) =>
      knownCharacters.some((character) => character.displayName === entry.displayName),
    ).flatMap((entry) => entry.aliases),
  );

  const missing = new Set<string>();
  for (const clause of prompt.split(/[,.!?\n]/)) {
    const candidate = extractCharacterCandidateFromClause(clause);
    if (!candidate || looksLikeScenePhrase(candidate)) {
      continue;
    }

    const candidateNormalized = candidate.toLowerCase();
    if ([...knownAliases].some((alias) => promptMentionsAlias(candidateNormalized, alias))) {
      continue;
    }
    if (KNOWN_CHARACTER_INVENTORY.some((entry) => entry.aliases.some((alias) => promptMentionsAlias(candidateNormalized, alias)))) {
      continue;
    }
    if (!normalizedPrompt.includes(candidateNormalized)) {
      continue;
    }

    missing.add(titleCase(candidate));
  }

  return [...missing];
}

export function resolvePromptCharacters(prompt: string): PromptCharacterResolution {
  const normalizedPrompt = prompt.toLowerCase();
  const knownCharacters = KNOWN_CHARACTER_INVENTORY.filter((entry) =>
    entry.aliases.some((alias) => promptMentionsAlias(normalizedPrompt, alias)),
  ).map((entry, index) => buildKnownCharacterDefinition(entry, prompt, index));

  return {
    knownCharacters,
    missingCharacterMentions: collectMissingCharacterMentions(prompt, knownCharacters),
  };
}

function getFallbackSpawnOrigin(manifest: CompiledSceneManifest): [number, number, number] {
  const firstSocket = manifest.runtime_surfaces.sockets.find((socket) => socket.role === 'npc_spawn');
  if (firstSocket) {
    return firstSocket.world_position;
  }

  const firstModule = manifest.modules[0];
  if (firstModule) {
    return firstModule.transform.position;
  }

  return [0, 0, 0];
}

function getFallbackSpawnPosition(
  origin: [number, number, number],
  index: number,
): [number, number, number] {
  const offset =
    FALLBACK_SPAWN_OFFSETS[index] ??
    [((index % 2 === 0 ? -1 : 1) * (2.4 + index)), 0, -(2.6 + index * 0.8)];

  return [
    Number((origin[0] + offset[0]).toFixed(2)),
    origin[1],
    Number((origin[2] + offset[2]).toFixed(2)),
  ];
}

export function planCharacterSpawns(
  manifest: CompiledSceneManifest,
  characters: CharacterSetupDefinition[],
): CharacterSpawnConfig[] {
  const spawnSockets = manifest.runtime_surfaces.sockets.filter((socket) => socket.role === 'npc_spawn');
  const fallbackOrigin = getFallbackSpawnOrigin(manifest);

  return characters.map((character, index) => {
    const socket = spawnSockets[index];
    const position = socket?.world_position ?? getFallbackSpawnPosition(fallbackOrigin, index);

    return {
      instanceId: character.instanceId,
      archetypeId: character.archetypeId,
      spawnAnchor: socket?.socket_id ?? `generated_character_spawn_${index + 1}`,
      position,
      sceneRole: character.sceneRole,
      displayName: character.displayName,
      roleLabel: character.roleLabel,
      personaPrompt: character.personaPrompt,
      contentSummary: character.contentSummary,
      sourcePrompt: character.sourcePrompt,
      voiceProfileId: character.voiceProfileId,
    };
  });
}

function humanizeWorldFamily(value: string): string {
  return value.replace(/[_-]+/g, ' ');
}

function summarizePropIds(manifest: CompiledSceneManifest): string {
  const propIds = [...new Set(manifest.props.map((prop) => prop.prop_id.replace(/[_-]+/g, ' ')))];
  return propIds.slice(0, 4).join(', ');
}

export function buildWorldFacts(prompt: string, manifest: CompiledSceneManifest): string[] {
  const facts = [
    `The player asked for: ${normalizeWhitespace(prompt)}.`,
    `The scene is a ${humanizeWorldFamily(manifest.world_family)} environment.`,
    `Lighting preset: ${manifest.atmosphere.lighting.replace(/[_-]+/g, ' ')}.`,
  ];
  const propSummary = summarizePropIds(manifest);
  if (propSummary) {
    facts.push(`Visible scene elements include ${propSummary}.`);
  }
  return facts;
}

export function buildSceneTags(prompt: string, manifest: CompiledSceneManifest): string[] {
  const promptWords = prompt
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 4)
    .slice(0, 6);

  return [...new Set([
    manifest.world_family,
    manifest.atmosphere.skybox,
    manifest.atmosphere.lighting,
    ...promptWords,
  ])];
}

export function formatSceneTitle(prompt: string, manifest: CompiledSceneManifest | null): string {
  if (manifest?.scene_id) {
    return titleCase(manifest.scene_id.replace(/[_-]+/g, ' '));
  }

  const shortened = normalizeWhitespace(prompt).split(/[,.]/)[0]?.trim();
  if (shortened) {
    return titleCase(shortened).slice(0, 48);
  }

  return 'World Studio';
}
