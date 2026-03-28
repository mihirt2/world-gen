import OpenAI from 'openai';
import type { ActorTurn, EmotionTag, ActionTag } from '@/lib/character/types';
import { ACTION_VOCABULARY, EMOTION_VOCABULARY } from '@/lib/character/types';
import { contextToMessages, buildMemorySummarizationPrompt } from './dialogueContext';
import type { DialogueRequestContext, CharacterMemory } from '@/lib/character/types';

// ─── OpenRouter client (OpenAI-compatible) ───────────────────────────────────
function getClient(): OpenAI {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is not set');
  return new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey,
    defaultHeaders: {
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'world-gen',
    },
  });
}

const ACTOR_MODEL = process.env.OPENROUTER_ACTOR_MODEL ?? 'nousresearch/hermes-3-llama-3.1-405b';

// ─── Parse and validate ActorTurn JSON from raw model output ─────────────────
function parseActorTurn(raw: string): ActorTurn {
  // Strip markdown code fences if the model wraps in ```json ... ```
  const cleaned = raw.replace(/```(?:json)?\n?/g, '').trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error(`Actor model returned non-JSON: ${raw.slice(0, 200)}`);
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Actor model returned null or non-object JSON');
  }

  const obj = parsed as Record<string, unknown>;

  // Validate and sanitize each field
  const spoken_text =
    typeof obj.spoken_text === 'string' ? obj.spoken_text : 'I am not sure what to say.';

  const emotion: EmotionTag = EMOTION_VOCABULARY.includes(obj.emotion as EmotionTag)
    ? (obj.emotion as EmotionTag)
    : 'neutral';

  const gesture: ActionTag = ACTION_VOCABULARY.includes(obj.gesture as ActionTag)
    ? (obj.gesture as ActionTag)
    : 'idle';

  const movement_intent: ActionTag = ACTION_VOCABULARY.includes(obj.movement_intent as ActionTag)
    ? (obj.movement_intent as ActionTag)
    : 'hold_position';

  const memory_write =
    typeof obj.memory_write === 'string' ? obj.memory_write : '';

  const rawDelta =
    typeof obj.state_delta === 'object' && obj.state_delta !== null
      ? (obj.state_delta as Record<string, unknown>)
      : {};

  const state_delta = {
    trust:
      typeof rawDelta.trust === 'number'
        ? Math.max(-5, Math.min(5, Math.round(rawDelta.trust)))
        : 0,
    tension:
      typeof rawDelta.tension === 'number'
        ? Math.max(-0.2, Math.min(0.2, rawDelta.tension))
        : 0,
  };

  return { spoken_text, emotion, gesture, movement_intent, memory_write, state_delta };
}

// ─── Main: get an actor turn from the LLM ────────────────────────────────────
export async function getActorTurn(ctx: DialogueRequestContext): Promise<ActorTurn> {
  const { system, user } = contextToMessages(ctx);
  const client = getClient();

  const completion = await client.chat.completions.create({
    model: ACTOR_MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    temperature: 0.7,
    max_tokens: 400,
  });

  const raw = completion.choices[0]?.message?.content ?? '';
  return parseActorTurn(raw);
}

// ─── Summarize character memory ───────────────────────────────────────────────
export async function summarizeMemory(memory: CharacterMemory): Promise<string> {
  const { system, user } = buildMemorySummarizationPrompt(memory);
  const client = getClient();

  const completion = await client.chat.completions.create({
    model: ACTOR_MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    temperature: 0.3,
    max_tokens: 200,
  });

  return completion.choices[0]?.message?.content?.trim() ?? memory.summary;
}
