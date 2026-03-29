import { NextRequest, NextResponse } from 'next/server';
import { executePlanningToolCall } from '@world-gen/world-engine';

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json();
    const result = executePlanningToolCall(body);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
