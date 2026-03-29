# vLLM UI Prototype

Isolated Next.js prototype for debounced prompt feedback across:

- environment prompts
- character prompts
- scene edit prompts

It does not modify or share runtime paths with `apps/web`.

## Run

```bash
pnpm --filter @world-gen/vllm-ui-prototype dev
```

Open `http://localhost:3002`.

## Environment

Set the feedback service URL:

```env
NEXT_PUBLIC_FEEDBACK_SERVICE_URL=http://127.0.0.1:8084
```

The browser talks only to local Next API routes. Those routes proxy requests to the configured feedback service and keep the prototype isolated from CORS and upstream details.

## Features

- debounced prompt feedback for three prompt types
- local `mock` mode
- local or remote `vllm` mode
- optional streaming through SSE
- shared typed contract via `@world-gen/vllm-feedback-types`

## Expected feedback fields

- `summary`
- `suggestions`
- `warnings`
- `followUpQuestions`
- `structuredTags`
- `qualityScore`
- `revisedPrompt`

## Pointing at a GPU host

1. Start vLLM on the GPU machine.
2. Start the local feedback service with:

```env
VLLM_FEEDBACK_MODE=vllm
VLLM_BASE_URL=http://your-gpu-host:8000/v1
VLLM_API_KEY=local-test-key
VLLM_MODEL=Qwen2.5-VL-72B-Instruct
```

3. Start this prototype with:

```env
NEXT_PUBLIC_FEEDBACK_SERVICE_URL=http://127.0.0.1:8084
```

## Tests

```bash
pnpm --filter @world-gen/vllm-ui-prototype test
pnpm --filter @world-gen/vllm-ui-prototype typecheck
```
