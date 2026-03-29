import { NextRequest } from 'next/server';

import { assertFeedbackRequest } from '@world-gen/vllm-feedback-types';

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
    const upstream = await fetch(`${getFeedbackServiceUrl()}/feedback/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify(payload),
    });

    if (!upstream.ok || !upstream.body) {
      const raw = await upstream.text().catch(() => '');
      return new Response(raw || `Feedback stream failed: ${upstream.status}`, {
        status: upstream.status || 502,
      });
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    return new Response(error instanceof Error ? error.message : 'Feedback stream proxy failed', {
      status: 400,
    });
  }
}
