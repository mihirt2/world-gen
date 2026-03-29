import { NextRequest, NextResponse } from 'next/server';
import { getActorTurn, summarizeMemory } from '@/lib/actor/actorModel';
import { shouldSummarizeMemory } from '@/lib/actor/dialogueContext';
import type { DialogueRequestContext, CharacterMemory } from '@/lib/character/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const context: DialogueRequestContext = body.context;
    const memory = body.memory as CharacterMemory | undefined;
    const turnIndex = typeof body.turnIndex === 'number' ? body.turnIndex : null;

    if (!context?.playerUtterance) {
      return NextResponse.json({ error: 'Missing playerUtterance in context' }, { status: 400 });
    }

    const turn = await getActorTurn(context);

    let memorySummary: { summary: string; lastSummarizedAt: number } | null = null;
    if (memory && turnIndex !== null) {
      const nextMemory: CharacterMemory = {
        ...memory,
        entries: turn.memory_write ? [...memory.entries, turn.memory_write] : memory.entries,
      };

      if (shouldSummarizeMemory(nextMemory, turnIndex)) {
        try {
          const summary = await summarizeMemory(nextMemory);
          memorySummary = { summary, lastSummarizedAt: turnIndex };
        } catch (summaryError) {
          console.warn('[actor-turn] memory summarization failed:', summaryError);
        }
      }
    }

    return NextResponse.json({ turn, memorySummary });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[actor-turn]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
