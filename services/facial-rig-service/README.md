# Facial Rig Service

Local microservice for the generated-avatar facial-rigging stage used by `apps/web`.

## Goal

Take a generated Meshy GLB URL, pass it through an FBX-based Reallusion Character Creator pipeline boundary, and return a speech-ready GLB URL for runtime use.

This service should be treated as an upstream-agnostic post-processing stage. It can accept:

- the current hosted Meshy GLB output
- a future GX10-backed image-to-3D output
- any other upstream humanoid GLB that matches the request contract

The service is designed so that:

- mock mode works immediately in CI and local development
- desktop mode is a real orchestration boundary for a workstation-backed Character Creator pipeline
- `apps/web` can keep using a simple `POST /facial-rig` contract

## Pipeline

```text
download GLB
-> GLB to FBX conversion
-> Character Creator worker
-> FBX to GLB conversion
-> morph inspection
-> morph normalization
-> result classification
-> deterministic output write
-> riggedGlbUrl response
```

In a GX10 deployment, the upstream shape becomes:

```text
GX10 image generation
-> GX10 image-to-3D
-> facial-rig-service
-> runtime-ready GLB
```

## API Contract

```http
POST /facial-rig
Content-Type: application/json
```

Request:

```json
{
  "glbUrl": "https://example.com/generated.glb",
  "previewUrl": "https://example.com/preview.png",
  "requestId": "custom_character_1",
  "displayName": "Example Character",
  "contentSummary": "short summary",
  "systemPrompt": "persona/system prompt",
  "animationPlan": ["idle breathing", "walk cycle"],
  "requiredMorphTargets": [
    "jawOpen",
    "mouthFunnel",
    "mouthPucker",
    "mouthSmileLeft",
    "mouthSmileRight"
  ]
}
```

Response:

```json
{
  "riggedGlbUrl": "http://localhost:8083/outputs/custom-character-1-abc123/facial-rigged.glb",
  "notes": [
    "Mock worker produced a full facial rig output with speech-ready morph targets.",
    "Full facial morph path selected."
  ]
}
```

If the service cannot produce a better speech-ready GLB, it still returns `200` with:

```json
{
  "notes": [
    "No useful speech rig could be produced."
  ]
}
```

## Routes

- `GET /health`
- `POST /facial-rig`
- `GET /outputs/:jobId/facial-rigged.glb`

## Environment

Required app-side setting:

```env
FACIAL_RIG_SERVICE_URL=http://localhost:8083
```

Service-side settings:

```env
FACIAL_RIG_PORT=8083
FACIAL_RIG_OUTPUT_DIR=services/facial-rig-service/outputs
FACIAL_RIG_TEMP_DIR=services/facial-rig-service/.tmp
FACIAL_RIG_PUBLIC_BASE_URL=http://127.0.0.1:8083

CC_WORKER_MODE=mock
CC_WORKER_TIMEOUT_MS=120000
CC_WORKER_MOCK_OUTCOME=full_facial_rig

BLENDER_BIN=blender
FBX2GLTF_BIN=FBX2glTF
GLTF_TRANSFORM_BIN=gltf-transform

CC_DESKTOP_WORKER_COMMAND=
```

Notes:

- `CC_WORKER_MODE=mock` is the default and requires no Character Creator installation.
- `CC_WORKER_MODE=desktop` expects a real desktop adapter command through `CC_DESKTOP_WORKER_COMMAND`.
- `BLENDER_BIN` and `FBX2GLTF_BIN` are only required for desktop mode.

## Mock Mode

Mock mode is production-shaped but not production-rigging. It simulates three outcomes:

- `full_facial_rig`
- `jaw_only_fallback`
- `failure`

This lets the whole service run locally and in CI without a Reallusion desktop install.

In mock mode:

- GLB to FBX conversion is simulated
- the Character Creator worker is simulated
- FBX to GLB conversion produces a synthetic GLB fixture with known morph targets
- morph inspection and normalization still run for real

## Desktop Mode

Desktop mode is a real orchestration boundary, not a fake cloud API wrapper.

The intended integration point is:

```ts
runCharacterCreatorWorker({
  inputFbx,
  outputFbx,
  requiredMorphTargets,
  displayName,
})
```

In this repo, desktop mode currently:

- writes a request sidecar next to the worker output path
- invokes `CC_DESKTOP_WORKER_COMMAND`
- expects that external adapter to produce the worker output FBX

This is the only intentionally incomplete production dependency, because the actual Character Creator desktop automation environment is external to this repo.

## Morph Handling

Canonical runtime morph targets:

- `jawOpen`
- `mouthFunnel`
- `mouthPucker`
- `mouthSmileLeft`
- `mouthSmileRight`

The service:

- inspects the final GLB for morph targets
- normalizes aliases into canonical runtime names
- classifies the result as:
  - full facial morph path
  - jaw-only fallback
  - failure

Example alias behavior:

- `Mouth_Merged` -> `jawOpen`
- ARKit-style `jawOpen` stays `jawOpen`

## Output

Output files are written to a deterministic location derived from `requestId` and `glbUrl`.

Returned URLs are served from:

```text
/outputs/<jobId>/facial-rigged.glb
```

## What Is Production Ready

Production ready in-repo:

- HTTP server
- typed request validation
- deterministic output paths
- download abstraction
- output persistence abstraction
- mockable conversion service boundary
- mockable Character Creator worker boundary
- morph inspection
- morph normalization
- result classification
- retry helper
- local smoke/contract suite

Mocked or environment-dependent:

- real GLB->FBX conversion through Blender
- real Character Creator desktop automation
- real FBX->GLB conversion through FBX2glTF or Blender

## Commands

Run locally in mock mode:

```bash
pnpm --filter @world-gen/facial-rig-service build
pnpm --filter @world-gen/facial-rig-service start
```

Auto-start with the web app from the repo root:

```bash
pnpm dev
```

That now starts both `@world-gen/web` and `@world-gen/facial-rig-service`.
If port `8083` is already serving a healthy `facial-rig-service` instance, the dev task reuses it instead of crashing with `EADDRINUSE`.

Run tests:

```bash
pnpm --filter @world-gen/facial-rig-service typecheck
pnpm --filter @world-gen/facial-rig-service test
```

Run the local end-to-end harness:

```bash
pnpm --filter @world-gen/facial-rig-service build
node services/facial-rig-service/dist/scripts/run-e2e.js
```

Run the cached Harry Potter smoke test against the local service pipeline:

```bash
pnpm --filter @world-gen/facial-rig-service smoke:cached -- "Harry Potter"
```

That reuses the cached Meshy GLB URL from `apps/web/.cache/character-pipeline-cache.json`, runs the local facial-rig pipeline, and prints the detected morph targets plus the classification tier.

## Sample curl

```bash
curl -X POST http://127.0.0.1:8083/facial-rig \
  -H "Content-Type: application/json" \
  -d '{
    "glbUrl": "https://example.com/generated.glb",
    "previewUrl": "https://example.com/preview.png",
    "requestId": "custom_character_1",
    "displayName": "Example Character",
    "contentSummary": "short summary",
    "systemPrompt": "persona/system prompt",
    "animationPlan": ["idle breathing", "walk cycle"],
    "requiredMorphTargets": ["jawOpen", "mouthFunnel", "mouthPucker", "mouthSmileLeft", "mouthSmileRight"]
  }'
```

## Runtime Fallback Behavior

If this service is unavailable or returns no `riggedGlbUrl`, `apps/web` falls back to:

1. the raw Meshy GLB
2. the archetype GLB, if present
3. the placeholder avatar

In a GX10 deployment, replace "raw Meshy GLB" with "raw upstream generated GLB". The fallback structure should stay the same.
