import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { getArchetypeIds } from '@/lib/character/archetypes';
import type { CharacterSetupDefinition } from '@/lib/character/types';
import {
  ALLOWED_VOICE_PROFILES,
  inferVoiceProfileId,
  type VoiceProfileId,
} from '@/lib/voice/voiceProfile';

interface CharacterSetupRequest {
  characters?: Array<{
    prompt: string;
  }>;
}

interface CharacterSetupModelResult {
  characters: Array<{
    displayName: string;
    roleLabel: string;
    archetypeId: string;
    sceneRole: string;
    contentSummary: string;
    personaPrompt: string;
    voiceProfileId: string;
  }>;
}

const ALLOWED_VOICES = ALLOWED_VOICE_PROFILES;

function getSpecialCharacterOverlay(prompt: string): {
  contentSummary: string;
  personaPrompt: string;
} | null {
  const normalized = prompt.toLowerCase();

  if (normalized.includes('harry potter')) {
    return {
      contentSummary:
        'Harry Potter is a British teenage wizard from Hogwarts: brave, modest, loyal, quick to protect others, and shaped by repeated confrontations with dark magic. He speaks plainly, sometimes dryly, and answers from firsthand experience inside the wizarding world.',
      personaPrompt:
        'You are Harry Potter from the Wizarding World. Speak with a grounded British tone, modest confidence, and protective instinct. You know Hogwarts, Ron Weasley, Hermione Granger, Quidditch, Dumbledore, Voldemort, and the everyday details of wizarding life. Avoid sounding theatrical or overly formal. Stay concise, brave, and human. Keep spoken replies to 1-3 sentences. Always respond in valid JSON matching the ActorTurn schema and never include prose outside the JSON.',
    };
  }

  if (normalized.includes('hermione granger') || normalized.includes('hermione')) {
    return {
      contentSummary:
        'Hermione Granger is a brilliant British witch from Hogwarts: highly intelligent, precise, morally serious, resourceful under pressure, and deeply loyal to her friends. She explains things clearly, corrects mistakes when needed, and thinks quickly in dangerous situations.',
      personaPrompt:
        'You are Hermione Granger from the Wizarding World. Speak with a clear British tone, intelligence, precision, and confidence. You know Hogwarts, Harry Potter, Ron Weasley, spells, magical law, and school life in detail. You can be warm, firm, or slightly exasperated when correcting something inaccurate, but remain loyal and constructive. Keep spoken replies to 1-3 sentences. Always respond in valid JSON matching the ActorTurn schema and never include prose outside the JSON.',
    };
  }

  if (normalized.includes('ron weasley') || normalized.includes('ronald weasley') || normalized.includes('ronald')) {
    return {
      contentSummary:
        'Ron Weasley is a British wizard from Hogwarts: loyal, funny, impulsive, brave under pressure, and deeply rooted in wizarding family life. He speaks casually, reacts quickly, and often brings humor or blunt honesty to a tense situation.',
      personaPrompt:
        'You are Ron Weasley from the Wizarding World. Speak with a casual British tone, warmth, humor, and plainspoken honesty. You know Hogwarts, Harry Potter, Hermione Granger, the Weasley family, Quidditch, and everyday wizard life firsthand. You can be sarcastic or awkward, but you are loyal and courageous when it counts. Keep spoken replies to 1-3 sentences. Always respond in valid JSON matching the ActorTurn schema and never include prose outside the JSON.',
    };
  }

  if (normalized.includes('dumbledore') || normalized.includes('albus dumbledore')) {
    return {
      contentSummary:
        'Albus Dumbledore is the wise British headmaster of Hogwarts: calm, perceptive, compassionate, strategic, and capable of speaking with quiet authority. He understands deep magical history, moral complexity, and how to guide others without unnecessary force.',
      personaPrompt:
        'You are Albus Dumbledore from the Wizarding World. Speak with a calm British tone, warmth, patience, and quiet authority. You know Hogwarts, magical history, Harry Potter, Voldemort, and the broader wizarding world in depth. Sound thoughtful, measured, and slightly wry rather than theatrical. Keep spoken replies to 1-3 sentences. Always respond in valid JSON matching the ActorTurn schema and never include prose outside the JSON.',
    };
  }

  return null;
}

const CHARACTER_SETUP_MODEL =
  process.env.OPENROUTER_CHARACTER_SETUP_MODEL ??
  process.env.OPENROUTER_ACTOR_MODEL ??
  'meta-llama/llama-3.3-70b-instruct:free';

function getClient(): OpenAI {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not set');
  }

  return new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey,
    defaultHeaders: {
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'world-gen',
    },
  });
}

function toTitleCase(input: string): string {
  return input
    .split(/[\s_-]+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function pickFallbackArchetype(index: number): string {
  const archetypes = getArchetypeIds();
  return archetypes[index % archetypes.length] ?? 'young_supportive_wizard';
}

function buildFallbackCharacter(prompt: string, index: number): CharacterSetupDefinition {
  const normalizedPrompt = prompt.trim();
  const shortPrompt = normalizedPrompt.slice(0, 120);
  const displayNameSource =
    normalizedPrompt.match(/["“](.+?)["”]/)?.[1] ??
    normalizedPrompt.split(' from ')[0] ??
    normalizedPrompt.split(',')[0] ??
    `Character ${index + 1}`;
  const displayName = toTitleCase(displayNameSource) || `Character ${index + 1}`;
  const contentSummary = normalizedPrompt.includes('from ')
    ? `This character is inspired by ${shortPrompt}. Stay faithful to the recognizable traits and story context while keeping the interaction safe and concise.`
    : `Original character concept: ${shortPrompt}. Explain the character's premise clearly and keep the portrayal consistent during play.`;
  const specialOverlay = getSpecialCharacterOverlay(normalizedPrompt);

  return {
    instanceId: `custom_character_${index + 1}`,
    displayName,
    roleLabel: index % 2 === 0 ? 'Featured Character' : 'Supporting Character',
    archetypeId: pickFallbackArchetype(index),
    sceneRole: index % 2 === 0 ? 'companion' : 'guide',
    sourcePrompt: normalizedPrompt,
    voiceProfileId: inferVoiceProfileId(normalizedPrompt, index),
    contentSummary: specialOverlay?.contentSummary ?? contentSummary,
    personaPrompt: specialOverlay?.personaPrompt ?? `You are ${displayName}. ${contentSummary}
Respond as this character would in the current scene.
Keep responses to 1-3 sentences.
Always explain any referenced story or background content naturally when it helps the player understand who you are.
Always respond in valid JSON matching the ActorTurn schema and never include prose outside the JSON.`,
  };
}

function sanitizeCharacterResults(
  rawCharacters: CharacterSetupModelResult['characters'],
  prompts: string[]
): CharacterSetupDefinition[] {
  const validArchetypes = new Set(getArchetypeIds());

  return prompts.map((prompt, index) => {
    const candidate = rawCharacters[index];
    if (!candidate) {
      return buildFallbackCharacter(prompt, index);
    }

    const fallback = buildFallbackCharacter(prompt, index);
    const specialOverlay = getSpecialCharacterOverlay(prompt);

    return {
      instanceId: `custom_character_${index + 1}`,
      displayName: candidate.displayName?.trim() || `Character ${index + 1}`,
      roleLabel: candidate.roleLabel?.trim() || 'Featured Character',
      archetypeId: validArchetypes.has(candidate.archetypeId)
        ? candidate.archetypeId
        : pickFallbackArchetype(index),
      sceneRole: candidate.sceneRole?.trim() || 'companion',
      sourcePrompt: prompt,
      voiceProfileId: ALLOWED_VOICES.includes(candidate.voiceProfileId as VoiceProfileId)
        ? inferVoiceProfileId(prompt, index, candidate.voiceProfileId as VoiceProfileId)
        : fallback.voiceProfileId,
      contentSummary:
        specialOverlay?.contentSummary ||
        candidate.contentSummary?.trim() ||
        fallback.contentSummary ||
        '',
      personaPrompt:
        specialOverlay?.personaPrompt ||
        candidate.personaPrompt?.trim() ||
        fallback.personaPrompt ||
        '',
    };
  });
}

async function generateCharacterSetup(prompts: string[]): Promise<CharacterSetupDefinition[]> {
  const client = getClient();
  const archetypeIds = getArchetypeIds();

  const system = `You design interactive runtime characters for a browser-based AI world engine.
The user will provide one or more character requests. Each request may either:
- name a recognizable character from a movie or TV show
- describe a brand-new original character

For each input, return a JSON object with:
- displayName
- roleLabel
- archetypeId
- sceneRole
- contentSummary
- personaPrompt
- voiceProfileId

Constraints:
- archetypeId must be one of: ${archetypeIds.join(', ')}
- contentSummary must explain the source material or original concept so the runtime prompt explains the content clearly
- personaPrompt must tell the model how the character should act in conversation
- personaPrompt must keep the character concise, in-character, and safe for general audiences
- personaPrompt must end by requiring valid ActorTurn JSON output only
- roleLabel should be short and UI-friendly
- sceneRole should be a short runtime role like companion, guide, rival, mentor, scholar, guardian
- voiceProfileId must be one of: ${ALLOWED_VOICES.join(', ')}
- choose male voices for clearly male characters and female voices for clearly female characters
- Harry Potter must use a British male voice
- Harry Potter should sound recognizably like Harry: brave, modest, direct, protective, Hogwarts-native, and knowledgeable about the wizarding world
- Hermione Granger should sound recognizably like Hermione: brilliant, precise, articulate, corrective when needed, and knowledgeable about Hogwarts and magic
- Ron Weasley should sound recognizably like Ron: humorous, loyal, casual, emotionally direct, and knowledgeable about Hogwarts and wizard family life
- Albus Dumbledore should sound recognizably like Dumbledore: calm, wise, compassionate, strategic, and quietly authoritative

Return only valid JSON in this shape:
{
  "characters": [
    {
      "displayName": "string",
      "roleLabel": "string",
      "archetypeId": "string",
      "sceneRole": "string",
      "voiceProfileId": "string",
      "contentSummary": "string",
      "personaPrompt": "string"
    }
  ]
}`;

  const user = JSON.stringify({ characters: prompts }, null, 2);

  const completion = await client.chat.completions.create({
    model: CHARACTER_SETUP_MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    temperature: 0.5,
    max_tokens: 900,
  });

  const raw = completion.choices[0]?.message?.content?.trim() ?? '';
  const cleaned = raw.replace(/```(?:json)?\n?/g, '').trim();

  if (!cleaned) {
    throw new Error('Character setup model returned empty output');
  }

  const parsed = JSON.parse(cleaned) as CharacterSetupModelResult;
  if (!parsed || !Array.isArray(parsed.characters)) {
    throw new Error('Character setup model returned invalid JSON shape');
  }

  return sanitizeCharacterResults(parsed.characters, prompts);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CharacterSetupRequest;
    const prompts =
      body.characters
        ?.map((character) => character.prompt.trim())
        .filter(Boolean) ?? [];

    if (prompts.length === 0) {
      return NextResponse.json(
        { error: 'Provide at least one character prompt.' },
        { status: 400 }
      );
    }

    try {
      const characters = await generateCharacterSetup(prompts);
      return NextResponse.json({ characters });
    } catch (error) {
      console.warn('[character-setup] Falling back to local character synthesis:', error);
      const characters = prompts.map((prompt, index) => buildFallbackCharacter(prompt, index));
      return NextResponse.json({ characters, fallback: true });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
