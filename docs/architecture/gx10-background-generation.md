# ASUS Ascent GX10 Background Generation Plan

## Purpose

This document explains how to integrate an ASUS Ascent GX10 into `world-gen` without collapsing the current browser runtime, service boundaries, or fallback behavior.

The recommended role is:

- keep `apps/web` on the normal local machine
- use the GX10 as a remote ARM64 GPU host for background generation
- keep every GX10-backed stage behind an explicit HTTP service boundary

## Why this fits the repo

The repo already splits browser/runtime work from service work:

- `apps/web` owns user interaction, runtime state, rendering, and fallback behavior
- `services/facial-rig-service` is already a local microservice boundary
- `services/orchestrator` is already a service boundary for planning work

The expensive work in the project is naturally asynchronous:

- concept-image generation
- image-to-3D generation
- facial rigging / avatar post-processing
- optional later local model serving

That makes the GX10 a better fit as a **remote generation appliance** than as the machine that runs the full web app.

## External references

- ASUS Ascent GX10:
  - https://www.asus.com/us/site/asus-ascent-gx10/
- NVIDIA DGX Spark overview:
  - https://www.nvidia.com/en-us/products/workstations/dgx-spark/
- NVIDIA DGX Spark container runtime:
  - https://docs.nvidia.com/dgx/dgx-spark/nvidia-container-runtime-for-docker.html
- NVIDIA DGX Spark NGC guidance:
  - https://docs.nvidia.com/dgx/dgx-spark/ngc.html

## Recommended topology

```text
Local development machine
  - apps/web
  - browser runtime
  - Next.js
  - local env files
  - local debug loop

            |
            | HTTP over LAN
            v

ASUS Ascent GX10
  - ARM64 Linux / Ubuntu base
  - Docker + NVIDIA runtime
  - one container per background generation service
  - durable output/cache directories
```

## What should run on the GX10 first

### Phase 1: facial rigging and avatar post-processing

Move first:

- `services/facial-rig-service`
- future avatar cleanup or post-process workers

Why:

- smallest blast radius
- already service-shaped
- directly improves generated-avatar quality and lip sync

### Phase 2: image generation and image-to-3D

Best second-stage targets:

- concept-image generation
- image-to-3D conversion

This should replace or augment hosted providers while preserving the same logical pipeline.

### Phase 3: planner/model-serving

Possible later target:

- `services/orchestrator`

This should happen only after the generation and asset services are stable.

## Integration model

### Current logical pipeline

```text
character setup
-> prompt generation
-> image generation
-> image-to-3D
-> facial rigging
-> runtime spawn
```

### GX10-backed logical pipeline

```text
apps/web
-> prompt generation
-> GX10 image generation service
-> GX10 image-to-3D service
-> GX10 facial-rigging service
-> /api/generated-avatar proxy
-> runtime spawn
```

The user-facing runtime should not care whether the upstream provider is hosted or GX10-backed.

## Environment design

Suggested GX10 env shape:

```env
GX10_BASE_URL=http://gx10.local
GX10_IMAGE_SERVICE_URL=http://gx10.local:8090
GX10_MESH_SERVICE_URL=http://gx10.local:8091
FACIAL_RIG_SERVICE_URL=http://gx10.local:8083
GX10_ORCHESTRATOR_URL=http://gx10.local:8092
```

Recommended rule:

- if a GX10 service URL is set, prefer that stage
- otherwise fall back to the current hosted provider

## Service boundaries to preserve

### Image generation service

- request: prompt + negative prompt + sizing
- response: image URL or durable stored asset path

### Image-to-3D service

- request: image URL or uploaded image
- response: GLB URL + preview URL + task metadata

### Facial-rigging service

- request: upstream GLB + metadata + required morph targets
- response: speech-ready GLB URL + notes

### Orchestrator service

- request: planning intent or prompt context
- response: typed draft or bounded planning response

## ARM64 implications

Treat ARM64 as a real constraint.

Recommended operating rules:

- containerize every GX10-hosted service
- pin binaries explicitly
- keep toolchains isolated per service image
- avoid assuming the entire monorepo should run on the GX10

Do not use the GX10 as the main `pnpm dev` machine.

## Caching

The repo already has a local generated-character cache:

```text
apps/web/.cache/character-pipeline-cache.json
```

GX10 integration should preserve that behavior:

- case-insensitive matching
- description-first reuse
- conservative fuzzy name reuse
- stage-specific reuse of generated artifacts

Long term, GX10-backed stages should prefer durable local outputs over expiring third-party signed URLs.

## Fallback behavior

GX10 failures should not block the runtime.

The fallback chain should remain:

1. GX10-generated runtime-ready GLB
2. raw generated GLB
3. archetype/local avatar
4. placeholder avatar

If a GX10 stage fails:

- log the stage clearly
- return actionable notes
- preserve earlier successful artifacts
- let the runtime continue

## Recommendation summary

The most sensible GX10 plan for this repo is:

1. keep `apps/web` local
2. use GX10 as a remote ARM64 GPU service host
3. move facial rigging first
4. move image generation and image-to-3D second
5. move planner/model-serving later if needed

That approach matches the current repo structure much better than trying to run the whole project on the GX10.
