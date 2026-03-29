# vLLM Feedback Prototype

This prototype is isolated from the production app.

Added workspaces:

- [apps/vllm-ui-prototype](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\vllm-ui-prototype)
- [services/vllm-feedback-service](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\services\vllm-feedback-service)
- [packages/vllm-feedback-types](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\packages\vllm-feedback-types)

## What It Does

The prototype provides background prompt feedback for:

- environment prompts
- character prompts
- scene edit prompts

The frontend debounces user input and calls the feedback service, which can run in:

- `mock` mode
- `vllm` mode

Default model:

```text
Qwen2.5-VL-72B-Instruct
```

## Structured Feedback Contract

Every feedback response returns:

- `summary`
- `suggestions`
- `warnings`
- `followUpQuestions`
- `structuredTags`
- `qualityScore`
- `revisedPrompt`

## Local Run

### 1. Start the feedback service

```bash
pnpm --filter @world-gen/vllm-feedback-service build
pnpm --filter @world-gen/vllm-feedback-service start
```

### 2. Start the frontend prototype

```bash
pnpm --filter @world-gen/vllm-ui-prototype dev
```

Open:

```text
http://localhost:3002
```

## Local Mock Mode

`services/vllm-feedback-service/.env.example` defaults to:

```env
VLLM_FEEDBACK_MODE=mock
VLLM_MODEL=Qwen2.5-VL-72B-Instruct
```

That means you can test the full UI flow without a running vLLM server.

## Local vLLM Mode

Point the service at a local OpenAI-compatible vLLM endpoint:

```env
VLLM_FEEDBACK_MODE=vllm
VLLM_BASE_URL=http://127.0.0.1:8001/v1
VLLM_API_KEY=EMPTY
VLLM_MODEL=Qwen2.5-VL-72B-Instruct
```

Frontend env:

```env
NEXT_PUBLIC_FEEDBACK_SERVICE_URL=http://127.0.0.1:8095
```

## DGX Spark Guidance

If DGX Spark hosts the vLLM server, keep the same feedback service and only change the backend target:

```env
VLLM_FEEDBACK_MODE=vllm
VLLM_BASE_URL=http://dgx-spark-host:8001/v1
VLLM_API_KEY=EMPTY
VLLM_MODEL=Qwen2.5-VL-72B-Instruct
```

Recommended topology:

```text
browser
-> apps/vllm-ui-prototype
-> services/vllm-feedback-service
-> DGX Spark vLLM endpoint
```

This keeps:

- browser/UI logic local
- prompt feedback logic in one small service
- heavy model serving on DGX Spark

## Validation Commands

```bash
pnpm --filter @world-gen/vllm-feedback-types test
pnpm --filter @world-gen/vllm-feedback-service test
pnpm --filter @world-gen/vllm-ui-prototype test
pnpm --filter @world-gen/vllm-ui-prototype typecheck
```
