import { NextRequest, NextResponse } from 'next/server';
import { getActorTurn } from '@/lib/actor/actorModel';
import type { DialogueRequestContext } from '@/lib/character/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const context: DialogueRequestContext = body.context;

    if (!context?.playerUtterance) {
      return NextResponse.json({ error: 'Missing playerUtterance in context' }, { status: 400 });
    }

    const turn = await getActorTurn(context);
    return NextResponse.json({ turn });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[actor-turn]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
