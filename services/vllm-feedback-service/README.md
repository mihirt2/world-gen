# vLLM Feedback Service

Small isolated HTTP service for prompt feedback. It is designed for local development and for pointing at an OpenAI-compatible vLLM server running elsewhere, including a DGX Spark or another SSH-accessible GPU box.

It does not modify or depend on the production `apps/web` runtime.

## Modes

- `mock`
  - deterministic local responses
  - useful for CI and UI iteration
- `vllm`
  - forwards requests to a local or remote OpenAI-compatible vLLM endpoint

## Default model

```text
Qwen2.5-VL-72B-Instruct
```

## Environment

```env
PORT=8084
VLLM_FEEDBACK_MODE=mock
VLLM_BASE_URL=http://127.0.0.1:8000/v1
VLLM_API_KEY=
VLLM_MODEL=Qwen2.5-VL-72B-Instruct
VLLM_TIMEOUT_MS=30000
VLLM_LOG_MODEL_IO=1
VLLM_LOG_MAX_CHARS=4000
```

## Endpoints

### `GET /health`

Returns:

```json
{
  "ok": true,
  "mode": "mock",
  "model": "Qwen2.5-VL-72B-Instruct"
}
```

### `POST /feedback`

Request:

```json
{
  "promptType": "environment",
  "prompt": "A rainy cyberpunk alley with one strong focal landmark.",
  "context": "Used during scene authoring.",
  "mode": "vllm",
  "stream": false
}
```

Response:

```json
{
  "summary": "Readable baseline prompt, but it can be more specific.",
  "suggestions": ["Name a clear focal point."],
  "warnings": ["The mood is still slightly generic."],
  "followUpQuestions": ["What should remain unchanged?"],
  "structuredTags": ["environment", "high-signal"],
  "qualityScore": 82,
  "revisedPrompt": "A rain-soaked cyberpunk alley..."
}
```

### `POST /feedback/stream`

Returns Server-Sent Events with:

- `status`
- `partial`
- `complete`
- `error`

`mock` mode emits deterministic partial events. `vllm` mode proxies upstream deltas when available and emits a final structured result after JSON parsing succeeds.

## Run locally

```bash
pnpm --filter @world-gen/vllm-feedback-service build
pnpm --filter @world-gen/vllm-feedback-service start
```

## Test

```bash
pnpm --filter @world-gen/vllm-feedback-service typecheck
pnpm --filter @world-gen/vllm-feedback-service test
```

When `VLLM_LOG_MODEL_IO=1`, the service logs the upstream model payload and raw model response with truncation controlled by `VLLM_LOG_MAX_CHARS`.

## Pointing at DGX Spark or another GPU host

If your vLLM server is running on another machine:

```env
VLLM_FEEDBACK_MODE=vllm
VLLM_BASE_URL=http://your-gpu-host:8000/v1
VLLM_API_KEY=local-test-key
VLLM_MODEL=Qwen2.5-VL-72B-Instruct
```

Then this service becomes the stable local adapter the UI prototype calls.
