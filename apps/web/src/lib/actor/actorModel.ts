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

interface ActorCompletionDebugInfo {
  model: string;
  responseId?: string;
  finishReason?: string | null;
  rawLength: number;
  preview: string;
}

function sanitizePreview(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 240);
}

function extractStringField(raw: string, field: string): string | null {
  const fieldPattern = new RegExp(`"${field}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)`, 'i');
  const match = raw.match(fieldPattern);
  if (!match) return null;

  return match[1]
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .replace(/\\\\/g, '\\')
    .trim();
}

function extractNumberField(raw: string, field: string): number | null {
  const fieldPattern = new RegExp(`"${field}"\\s*:\\s*(-?\\d+(?:\\.\\d+)?)`, 'i');
  const match = raw.match(fieldPattern);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function extractEnumField<T extends readonly string[]>(
  raw: string,
  field: string,
  allowed: T,
  fallback: T[number]
): T[number] {
  const value = extractStringField(raw, field);
  return value && allowed.includes(value as T[number]) ? (value as T[number]) : fallback;
}

function parsePartialActorTurn(raw: string): ActorTurn | null {
  const spokenText = extractStringField(raw, 'spoken_text');
  if (!spokenText) return null;

  return {
    spoken_text: spokenText,
    emotion: extractEnumField(raw, 'emotion', EMOTION_VOCABULARY, 'neutral'),
    gesture: extractEnumField(raw, 'gesture', ACTION_VOCABULARY, 'idle'),
    movement_intent: extractEnumField(
      raw,
      'movement_intent',
      ACTION_VOCABULARY,
      'hold_position'
    ),
    memory_write: extractStringField(raw, 'memory_write') ?? '',
    state_delta: {
      trust: Math.max(-5, Math.min(5, Math.round(extractNumberField(raw, 'trust') ?? 0))),
      tension: Math.max(-0.2, Math.min(0.2, extractNumberField(raw, 'tension') ?? 0)),
    },
  };
}

// ─── Parse and validate ActorTurn JSON from raw model output ─────────────────
function parseActorTurn(raw: string, debugInfo: ActorCompletionDebugInfo): ActorTurn {
  // Strip markdown code fences if the model wraps in ```json ... ```
  const cleaned = raw.replace(/```(?:json)?\n?/g, '').trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const partial = parsePartialActorTurn(cleaned);
    if (partial) {
      console.warn('[actorModel] Salvaged partial actor response', debugInfo);
      return partial;
    }
    console.error('[actorModel] Non-JSON actor response', debugInfo);
    throw new Error(`Actor model returned non-JSON: ${debugInfo.preview}`);
  }

  if (typeof parsed !== 'object' || parsed === null) {
    console.error('[actorModel] Null/non-object actor response', debugInfo);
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
    max_tokens: 550,
  });

  const raw = completion.choices[0]?.message?.content ?? '';
  return parseActorTurn(raw, {
    model: ACTOR_MODEL,
    responseId: completion.id,
    finishReason: completion.choices[0]?.finish_reason ?? null,
    rawLength: raw.length,
    preview: sanitizePreview(raw),
  });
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
