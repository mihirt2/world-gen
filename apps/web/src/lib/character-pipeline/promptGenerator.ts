import OpenAI from 'openai';
import type { CharacterInput, GeneratedCharacterPrompt } from './types';

const PROMPT_MODEL =
  process.env.OPENROUTER_CHARACTER_PIPELINE_MODEL ??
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

function sanitizeRequestId(index: number, preferredName?: string): string {
  const base = (preferredName ?? `character_${index + 1}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);

  return `${base || 'character'}_${index + 1}`;
}

function fallbackPrompt(input: CharacterInput, index: number): GeneratedCharacterPrompt {
  const requestId = input.requestId ?? sanitizeRequestId(index, input.preferredName);
  const displayName = input.preferredName?.trim() || `Character ${index + 1}`;
  const contentSummary = `Character concept derived from: ${input.description.trim()}`;

  return {
    requestId,
    displayName,
    roleLabel: 'Generated Character',
    contentSummary,
    systemPrompt: `You are ${displayName}. ${contentSummary}. Stay in character inside a browser-delivered embodied world with voice and chat. Keep spoken replies to 1-3 sentences. Always respond in valid JSON matching the ActorTurn schema and never add prose outside the JSON.`,
    visualPrompt: `${input.description.trim()}, complete full human body from head to toe, standing hero pose, both arms fully visible, both legs fully visible, both feet fully visible on the ground, centered in frame, production concept art, neutral background, realistic human proportions, average adult height around 1.75m to 1.8m unless the concept explicitly calls for a different scale, slightly fuller lips and a slightly larger mouth for clearer facial readability, not miniature, not giant, no cut-off limbs, no cropped framing`,
    negativePrompt: 'upper body only, half body, bust portrait, cropped body, cropped at waist, cropped at knees, missing legs, missing feet, extra limbs, duplicate character, text overlay, watermark, low detail, blurry',
    animationPlan: [
      'idle breathing',
      'walk cycle',
      'talk calm',
      'talk excited',
      'listen neutral',
      'gesture point',
      'gesture reassure',
      'signature emote',
    ],
  };
}

function extractJsonCandidate(raw: string): string {
  const cleaned = raw.replace(/```(?:json)?\n?/g, '').replace(/```/g, '').trim();

  if (!cleaned) {
    return cleaned;
  }

  if (
    (cleaned.startsWith('{') && cleaned.endsWith('}')) ||
    (cleaned.startsWith('[') && cleaned.endsWith(']'))
  ) {
    return cleaned;
  }

  const firstObjectStart = cleaned.indexOf('{');
  const lastObjectEnd = cleaned.lastIndexOf('}');
  if (firstObjectStart !== -1 && lastObjectEnd !== -1 && lastObjectEnd > firstObjectStart) {
    return cleaned.slice(firstObjectStart, lastObjectEnd + 1);
  }

  const firstArrayStart = cleaned.indexOf('[');
  const lastArrayEnd = cleaned.lastIndexOf(']');
  if (firstArrayStart !== -1 && lastArrayEnd !== -1 && lastArrayEnd > firstArrayStart) {
    return cleaned.slice(firstArrayStart, lastArrayEnd + 1);
  }

  return cleaned;
}

function normalizeParsedCharacters(
  parsed: unknown
): { characters?: GeneratedCharacterPrompt[] } {
  if (Array.isArray(parsed)) {
    return { characters: parsed as GeneratedCharacterPrompt[] };
  }

  if (parsed && typeof parsed === 'object') {
    return parsed as { characters?: GeneratedCharacterPrompt[] };
  }

  return {};
}

function parsePromptResult(raw: string, inputs: CharacterInput[]): GeneratedCharacterPrompt[] {
  const candidate = extractJsonCandidate(raw);
  const parsed = normalizeParsedCharacters(JSON.parse(candidate));

  if (!parsed || !Array.isArray(parsed.characters) || parsed.characters.length !== inputs.length) {
    throw new Error('Character prompt generator returned an invalid JSON payload');
  }

  return parsed.characters.map((character, index) => ({
    requestId:
      typeof character.requestId === 'string' && character.requestId.trim()
        ? character.requestId.trim()
        : inputs[index].requestId ?? sanitizeRequestId(index, inputs[index].preferredName),
    displayName:
      typeof character.displayName === 'string' && character.displayName.trim()
        ? character.displayName.trim().slice(0, 48)
        : fallbackPrompt(inputs[index], index).displayName,
    roleLabel:
      typeof character.roleLabel === 'string' && character.roleLabel.trim()
        ? character.roleLabel.trim().slice(0, 48)
        : 'Generated Character',
    contentSummary:
      typeof character.contentSummary === 'string'
        ? character.contentSummary.trim().slice(0, 240)
        : fallbackPrompt(inputs[index], index).contentSummary,
    systemPrompt:
      typeof character.systemPrompt === 'string' && character.systemPrompt.trim()
        ? character.systemPrompt.trim()
        : fallbackPrompt(inputs[index], index).systemPrompt,
    visualPrompt:
      typeof character.visualPrompt === 'string' && character.visualPrompt.trim()
        ? character.visualPrompt.trim()
        : fallbackPrompt(inputs[index], index).visualPrompt,
    negativePrompt:
      typeof character.negativePrompt === 'string' && character.negativePrompt.trim()
        ? character.negativePrompt.trim()
        : fallbackPrompt(inputs[index], index).negativePrompt,
    animationPlan:
      Array.isArray(character.animationPlan) && character.animationPlan.every((step) => typeof step === 'string')
        ? character.animationPlan.slice(0, 12)
        : fallbackPrompt(inputs[index], index).animationPlan,
  }));
}

export async function generateCharacterPrompts(
  inputs: CharacterInput[]
): Promise<GeneratedCharacterPrompt[]> {
  const client = getClient();
  const system = `You generate pipeline-ready character definitions for a browser AI world engine.

For each user character description, return JSON only in this exact shape:
{
  "characters": [
    {
      "requestId": "stable id",
      "displayName": "short visible name",
      "roleLabel": "short UI role label",
      "contentSummary": "1-2 sentence explanation of who this character is and what source content or concept they come from",
      "systemPrompt": "system prompt telling the dialogue model exactly how the character should act in voice/chat interaction inside a browser-delivered 3D world",
      "visualPrompt": "high quality full-body concept art prompt for fal.ai FLUX image generation showing a complete human from head to toe with both legs and both feet visible, realistic human proportions, and average adult height around 1.75m to 1.8m",
      "negativePrompt": "negative prompt for image generation",
      "animationPlan": ["idle breathing", "walk cycle", "talk calm", "signature emote"]
    }
  ]
}

Rules:
- The user may name a known movie or TV character or describe a new one.
- contentSummary must clearly explain the content/source concept.
- systemPrompt must explain how the character should act, speak, and remain consistent.
- systemPrompt must explicitly mention that the runtime is a browser-delivered embodied world with voice and chat.
- visualPrompt must describe a full-body character concept image suitable for image-to-3D conversion.
- visualPrompt should strongly bias toward realistic human proportions and slightly taller adult height, roughly 1.75m to 1.85m unless the user explicitly asks for a different scale.
- visualPrompt should also bias toward slightly fuller lips and a slightly larger mouth so the face reads more clearly in the runtime.
- visualPrompt must explicitly require a complete head-to-toe human figure with both arms, both legs, and both feet visible in frame unless the user explicitly asks for a non-human or intentionally cropped concept.
- animationPlan should include a practical set of rigging/animation targets for this character.
- Return JSON only.`;

  const user = JSON.stringify({
    characters: inputs.map((input, index) => ({
      requestId: input.requestId ?? sanitizeRequestId(index, input.preferredName),
      preferredName: input.preferredName ?? null,
      description: input.description,
    })),
  });

  try {
    const completion = await client.chat.completions.create({
      model: PROMPT_MODEL,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: 0.2,
      max_tokens: 1800,
    });

    const raw = completion.choices[0]?.message?.content ?? '';
    return parsePromptResult(raw, inputs);
  } catch (error) {
    console.warn('[character-pipeline] Prompt generation parse/model failure detail:', {
      model: PROMPT_MODEL,
      error: error instanceof Error ? error.message : String(error),
    });
    console.warn('[character-pipeline] Falling back to local prompt generation:', error);
    return inputs.map((input, index) => fallbackPrompt(input, index));
  }
}
