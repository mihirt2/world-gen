import type { DialogueTurn, CharacterMemory, CharacterState, DialogueRequestContext } from '@/lib/character/types';
import { getArchetype } from '@/lib/character/archetypes';

const MAX_RECENT_TURNS = 8;
const MEMORY_SUMMARIZE_EVERY = 10; // turns between compressions

// ─── Build the context object sent to the Actor LLM ───────────────────────────
export function buildDialogueContext(
  character: CharacterState,
  history: DialogueTurn[],
  memory: CharacterMemory,
  playerUtterance: string,
  worldFacts: string[],
  sceneTags: string[]
): DialogueRequestContext {
  const archetype = getArchetype(character.archetypeId);
  const recentTurns = history.slice(-MAX_RECENT_TURNS);
  const personaSummary = character.personaPrompt ?? archetype.personaPrompt;
  const contentSummary = character.contentSummary?.trim();

  return {
    personaSummary,
    worldFacts: contentSummary ? [...worldFacts, `Character background: ${contentSummary}`] : worldFacts,
    recentTurns,
    memorySummary: memory.summary,
    playerUtterance,
    sceneTags,
    characterState: {
      trust: character.trust,
      tension: character.tension,
      mood: character.mood,
    },
  };
}

// ─── Convert context into the system + user messages for the LLM ──────────────
export function contextToMessages(ctx: DialogueRequestContext): {
  system: string;
  user: string;
} {
  const system = `${ctx.personaSummary}

WORLD CONTEXT:
${ctx.worldFacts.map((f) => `- ${f}`).join('\n')}

MEMORY SUMMARY:
${ctx.memorySummary || 'No prior interactions.'}

CURRENT SCENE TAGS: ${ctx.sceneTags.join(', ')}
CHARACTER STATE: trust=${ctx.characterState.trust}/100, tension=${ctx.characterState.tension.toFixed(2)}, mood=${ctx.characterState.mood}

REQUIRED OUTPUT FORMAT — respond only with this JSON, no other text:
{
  "spoken_text": "<what the character says aloud>",
  "emotion": "<one of: neutral|calm_supportive|curious|excited|worried|sad|stern|warm|fearful>",
  "gesture": "<one of: idle|face_player|take_small_step_closer|hold_position|walk_to_anchor|look_at_object|look_around|listen_neutral|talk_calm|talk_excited|gesture_reassure|gesture_point|gesture_shrug|turn_to_target|small_step_back>",
  "movement_intent": "<one of the same gesture list>",
  "memory_write": "<one sentence to store in long-term memory, or empty string>",
  "state_delta": { "trust": <-5 to +5 integer>, "tension": <-0.2 to +0.2 float> }
}`;

  const historyText = ctx.recentTurns
    .map((t) => `${t.role === 'player' ? 'PLAYER' : 'YOU'}: ${t.text}`)
    .join('\n');

  const user = `${historyText ? historyText + '\n' : ''}PLAYER: ${ctx.playerUtterance}`;

  return { system, user };
}

// ─── Determine if memory should be summarized this turn ───────────────────────
export function shouldSummarizeMemory(
  memory: CharacterMemory,
  currentTurnIndex: number
): boolean {
  return (
    memory.entries.length > 0 &&
    currentTurnIndex - memory.lastSummarizedAt >= MEMORY_SUMMARIZE_EVERY
  );
}

// ─── Build a memory summarization prompt ─────────────────────────────────────
export function buildMemorySummarizationPrompt(memory: CharacterMemory): {
  system: string;
  user: string;
} {
  return {
    system:
      'You are a memory compression assistant. Given a list of observations, produce a concise 2-3 sentence summary capturing the most important facts about the player and your relationship with them. Return only the summary text, no JSON.',
    user: `Prior summary:\n${memory.summary || 'None.'}\n\nNew observations:\n${memory.entries.join('\n')}`,
  };
}
