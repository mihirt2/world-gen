import { NextRequest, NextResponse } from 'next/server';
import { runCharacterGenerationPipeline } from '@/lib/character-pipeline/pipeline';
import type { CharacterInput, CharacterPipelineOptions } from '@/lib/character-pipeline/types';

interface CharacterPipelineRequestBody {
  characters?: CharacterInput[];
  options?: CharacterPipelineOptions;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CharacterPipelineRequestBody;
    const characters =
      body.characters?.filter(
        (entry) => typeof entry?.description === 'string' && entry.description.trim().length > 0
      ) ?? [];

    if (characters.length === 0) {
      return NextResponse.json(
        { error: 'Provide at least one character description.' },
        { status: 400 }
      );
    }

    const results = await runCharacterGenerationPipeline(characters, body.options);
    return NextResponse.json({ results });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[character-pipeline]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
