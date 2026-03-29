import { NextRequest, NextResponse } from 'next/server';

import { assertFeedbackRequest, assertFeedbackResponse } from '@world-gen/vllm-feedback-types';

export const runtime = 'nodejs';

function getFeedbackServiceUrl(): string {
  const value = process.env.NEXT_PUBLIC_FEEDBACK_SERVICE_URL?.trim();
  if (!value) {
    throw new Error('NEXT_PUBLIC_FEEDBACK_SERVICE_URL is not set');
  }
  return value.replace(/\/+$/, '');
}

export async function POST(request: NextRequest) {
  try {
    const payload = assertFeedbackRequest(await request.json());
    const upstream = await fetch(`${getFeedbackServiceUrl()}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify(payload),
    });

    const raw = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      return NextResponse.json(
        { error: raw && typeof raw.error === 'string' ? raw.error : `Feedback service failed: ${upstream.status}` },
        { status: upstream.status }
      );
    }

    return NextResponse.json(assertFeedbackResponse(raw));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Feedback proxy failed' },
      { status: 400 }
    );
  }
}
