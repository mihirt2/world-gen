import {
  assertFeedbackRequest,
  assertFeedbackResponse,
  assertFeedbackStreamEvent,
  type FeedbackRequest,
  type FeedbackResponse,
} from '@world-gen/vllm-feedback-types';

export async function requestFeedback(request: FeedbackRequest, signal?: AbortSignal): Promise<FeedbackResponse> {
  const validatedRequest = assertFeedbackRequest(request);
  const response = await fetch('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validatedRequest),
    signal,
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload && typeof payload.error === 'string' ? payload.error : `Feedback request failed: ${response.status}`);
  }

  return assertFeedbackResponse(payload);
}

export async function streamFeedback(request: FeedbackRequest, signal?: AbortSignal): Promise<FeedbackResponse> {
  const validatedRequest = assertFeedbackRequest({ ...request, stream: true });
  const response = await fetch('/api/feedback/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validatedRequest),
    signal,
  });

  if (!response.ok || !response.body) {
    const message = await response.text().catch(() => `Feedback stream failed: ${response.status}`);
    throw new Error(message || `Feedback stream failed: ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let latest: FeedbackResponse | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const line = frame
        .split('\n')
        .map((entry) => entry.trim())
        .find((entry) => entry.startsWith('data:'));

      if (!line) {
        continue;
      }

      const event = assertFeedbackStreamEvent(JSON.parse(line.slice(5).trim()));
      if (event.type === 'complete') {
        latest = event.feedback;
      }
      if (event.type === 'error') {
        throw new Error(event.message);
      }
    }
  }

  if (!latest) {
    throw new Error('Feedback stream completed without a final result');
  }

  return latest;
}
