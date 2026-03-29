# vLLM Feedback Prototype Runbook

This runbook is the clean command order for the isolated prototype pieces:

- [packages/vllm-feedback-types](../packages/vllm-feedback-types/README.md)
- [services/vllm-feedback-service](../services/vllm-feedback-service/README.md)
- [apps/vllm-ui-prototype](../apps/vllm-ui-prototype/README.md)

The production app is not part of this flow.

## 1. Start vLLM on the GPU machine

SSH into the GPU host:

```bash
ssh you@your-gpu-host
```

Create a Python environment and install `vllm`:

```bash
python3 -m venv ~/.venvs/vllm
source ~/.venvs/vllm/bin/activate
pip install -U pip
pip install vllm
```

Optional but recommended:

```bash
export HF_HOME=~/hf-cache
export VLLM_API_KEY=local-test-key
```

Start the OpenAI-compatible server:

```bash
vllm serve Qwen/Qwen2.5-VL-72B-Instruct \
  --host 0.0.0.0 \
  --port 8000 \
  --api-key "$VLLM_API_KEY" \
  --trust-remote-code \
  --dtype auto \
  --generation-config vllm
```

The model will be downloaded into the Hugging Face cache on first run if it is not already present.

Quick SSH-side check:

```bash
curl http://127.0.0.1:8000/v1/chat/completions \
  -H "Authorization: Bearer local-test-key" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "Qwen/Qwen2.5-VL-72B-Instruct",
    "messages": [
      { "role": "user", "content": "Give me 3 short improvements for this environment prompt: A foggy ruined castle courtyard at night." }
    ]
  }'
```

## 2. Start the local feedback service

Open a terminal in the repo root:

```bash
cd services/vllm-feedback-service
copy .env.example .env
```

Set the env file to either mode below.

### Mock mode

```env
PORT=8084
VLLM_FEEDBACK_MODE=mock
VLLM_BASE_URL=http://127.0.0.1:8000/v1
VLLM_API_KEY=local-test-key
VLLM_MODEL=Qwen2.5-VL-72B-Instruct
VLLM_TIMEOUT_MS=30000
```

### Real vLLM mode

```env
PORT=8084
VLLM_FEEDBACK_MODE=vllm
VLLM_BASE_URL=http://your-gpu-host:8000/v1
VLLM_API_KEY=local-test-key
VLLM_MODEL=Qwen2.5-VL-72B-Instruct
VLLM_TIMEOUT_MS=30000
```

Build and start the service:

```bash
pnpm --filter @world-gen/vllm-feedback-service build
pnpm --filter @world-gen/vllm-feedback-service start
```

Local health check:

```bash
curl http://127.0.0.1:8084/health
```

Expected shape:

```json
{
  "ok": true,
  "mode": "mock",
  "model": "Qwen2.5-VL-72B-Instruct"
}
```

## 3. Start the isolated Next prototype

Open another terminal in the repo root:

```bash
cd apps/vllm-ui-prototype
copy .env.example .env.local
```

Set:

```env
NEXT_PUBLIC_FEEDBACK_SERVICE_URL=http://127.0.0.1:8084
```

Start the prototype:

```bash
pnpm --filter @world-gen/vllm-ui-prototype dev
```

Open:

```text
http://localhost:3002
```

## 4. Recommended first test sequence

1. Start the feedback service in `mock` mode.
2. Start the UI prototype.
3. Confirm the three prompt panels return structured feedback immediately.
4. Switch the feedback service to `vllm` mode.
5. Confirm the same prototype now returns live model feedback through the exact same UI.

## 5. Validation commands

Run from the repo root:

```bash
pnpm --filter @world-gen/vllm-feedback-types build
pnpm --filter @world-gen/vllm-feedback-service typecheck
pnpm --filter @world-gen/vllm-ui-prototype typecheck
```

## 6. Known local issues on this Windows machine

- `vitest` is currently failing to start here with a Vite `spawn EPERM` error. The test files are present, but I could not execute them successfully in this environment.
- `next build` for the prototype can also hit a Windows `.next` rename `EPERM` if the filesystem is holding a lock. The prototype `typecheck` passes.

## 7. What is already validated

- shared contract package builds
- feedback service typechecks and builds
- prototype app typechecks

That is enough to wire your GPU machine into the loop cleanly once the vLLM host is up.
