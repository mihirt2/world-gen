import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import type { CharacterArchetype } from '@/lib/character/types';
import {
  ALLOWED_VOICE_PROFILES,
  inferVoiceProfileId,
  type VoiceProfileId,
} from '@/lib/voice/voiceProfile';

const CHARACTER_MODEL =
  process.env.OPENROUTER_CHARACTER_MODEL ??
  process.env.OPENROUTER_ACTOR_MODEL ??
  'meta-llama/llama-3.3-70b-instruct:free';

const ALLOWED_VOICES = ALLOWED_VOICE_PROFILES;

const ALLOWED_ACCENTS = [
  '#3b82f6',
  '#8b5cf6',
  '#22c55e',
  '#f59e0b',
  '#ef4444',
  '#14b8a6',
] as const;

interface CharacterRequest {
  prompt: string;
}

interface GeneratedCharacterPayload {
  displayName: string;
  roleLabel: string;
  contentSummary: string;
  personaPrompt: string;
  voiceProfileId: (typeof ALLOWED_VOICES)[number];
  accentColor: (typeof ALLOWED_ACCENTS)[number];
}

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

function sanitizeId(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

function buildFallbackCharacter(prompt: string, index: number): GeneratedCharacterPayload {
  const title = prompt.trim() || `Character ${index + 1}`;
  return {
    displayName: title.slice(0, 40),
    roleLabel: 'Custom Character',
    contentSummary: `A character inspired by: ${title}.`,
    personaPrompt: `You are ${title}. Stay in character, respond clearly, and keep replies grounded in the requested concept. You are speaking inside a browser-based embodied world with voice and chat interaction. Keep responses to 1-3 sentences. Always respond in valid JSON matching the ActorTurn schema, with no prose outside the JSON.`,
    voiceProfileId: inferVoiceProfileId(title, index),
    accentColor: ALLOWED_ACCENTS[index % ALLOWED_ACCENTS.length],
  };
}

function parseGeneratedCharacters(raw: string, count: number): GeneratedCharacterPayload[] {
  const cleaned = raw.replace(/```(?:json)?\n?/g, '').trim();
  const parsed = JSON.parse(cleaned) as { characters?: GeneratedCharacterPayload[] };

  if (!parsed || !Array.isArray(parsed.characters) || parsed.characters.length !== count) {
    throw new Error('Character generator returned an unexpected payload shape');
  }

  return parsed.characters.map((character, index) => ({
    displayName: typeof character.displayName === 'string'
      ? character.displayName.trim().slice(0, 40)
      : `Character ${index + 1}`,
    roleLabel: typeof character.roleLabel === 'string'
      ? character.roleLabel.trim().slice(0, 40)
      : 'Custom Character',
    contentSummary: typeof character.contentSummary === 'string'
      ? character.contentSummary.trim().slice(0, 240)
      : '',
    personaPrompt: typeof character.personaPrompt === 'string'
      ? character.personaPrompt.trim()
      : buildFallbackCharacter('', index).personaPrompt,
    voiceProfileId: inferVoiceProfileId(
      `${character.displayName ?? ''} ${character.contentSummary ?? ''} ${character.personaPrompt ?? ''}`,
      index,
      ALLOWED_VOICES.includes(character.voiceProfileId as VoiceProfileId)
        ? (character.voiceProfileId as VoiceProfileId)
        : undefined
    ),
    accentColor: ALLOWED_ACCENTS.includes(character.accentColor)
      ? character.accentColor
      : ALLOWED_ACCENTS[index % ALLOWED_ACCENTS.length],
  }));
}

function toRuntimeArchetype(
  generated: GeneratedCharacterPayload,
  request: CharacterRequest,
  index: number
): CharacterArchetype {
  return {
    id: `runtime_${sanitizeId(generated.displayName || request.prompt || `character_${index + 1}`)}_${index + 1}`,
    displayName: generated.displayName || `Character ${index + 1}`,
    characterDescription: request.prompt,
    avatarAssetId: '',
    skeletonId: 'humanoid_standard_v1',
    facialRigId: 'face_rig_standard_52bs',
    voiceProfileId: generated.voiceProfileId,
    gestureSetId: 'gesture_set_runtime',
    movementProfileId: 'movement_runtime',
    conversationProfileId: 'runtime_generated_v1',
    roleLabel: generated.roleLabel || 'Custom Character',
    accentColor: generated.accentColor,
    contentSummary: generated.contentSummary,
    personaPrompt: generated.personaPrompt,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const requests = Array.isArray(body.requests)
      ? (body.requests as CharacterRequest[]).filter(
          (entry) => typeof entry?.prompt === 'string' && entry.prompt.trim().length > 0
        )
      : [];

    if (requests.length === 0) {
      return NextResponse.json({ error: 'At least one character request is required.' }, { status: 400 });
    }

    const systemPrompt = `You generate browser-runtime character definitions for an embodied AI world engine.

The user may request either:
- an existing recognizable character from film or television
- a completely original character

For each request, produce a grounded runtime-friendly adaptation that explains:
- who the character is
- what content or source they come from, if any
- how they should act in conversation
- how they should behave inside an interactive 3D world with voice and chat

Return JSON only in this exact shape:
{
  "characters": [
    {
      "displayName": "short visible name",
      "roleLabel": "short role label",
      "contentSummary": "1-2 sentence explanation of the character concept or source content",
      "personaPrompt": "detailed system prompt telling the character exactly how to act, speak, and stay in character in this world runtime",
      "voiceProfileId": "one of ${ALLOWED_VOICES.join(', ')}",
      "accentColor": "one of ${ALLOWED_ACCENTS.join(', ')}"
    }
  ]
}

Rules:
- keep displayName and roleLabel short
- personaPrompt must explicitly instruct the character to stay in character and answer as that character
- personaPrompt must mention that responses happen in a browser-delivered embodied world with voice and chat
- personaPrompt must require 1-3 sentence spoken replies
- personaPrompt must require valid JSON matching the ActorTurn schema and no prose outside the JSON
- if the request names a known character, preserve the recognizable tone and knowledge of that character without mentioning copyright or legality
- if the request is original, create a coherent identity from the description
- contentSummary must explain the content/source concept clearly enough for UI/debugging
- voiceProfileId must use a male voice for clearly male characters and a female voice for clearly female characters
- Harry Potter must use a British male voice`;

    let generated: GeneratedCharacterPayload[];

    try {
      const client = getClient();
      const completion = await client.chat.completions.create({
        model: CHARACTER_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: JSON.stringify({
              requests: requests.map((request, index) => ({
                slot: index + 1,
                prompt: request.prompt.trim(),
              })),
            }),
          },
        ],
        temperature: 0.7,
        max_tokens: 1400,
      });

      const raw = completion.choices[0]?.message?.content ?? '';
      generated = parseGeneratedCharacters(raw, requests.length);
    } catch (error) {
      console.warn('[generate-characters] Falling back to local character generation:', error);
      generated = requests.map((request, index) => buildFallbackCharacter(request.prompt, index));
    }

    const archetypes = generated.map((character, index) =>
      toRuntimeArchetype(character, requests[index], index)
    );

    return NextResponse.json({ archetypes });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[generate-characters]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
