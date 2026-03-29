# Trellis Service

Small self-hosted wrapper for running Microsoft TRELLIS as the `POST /image-to-3d` service expected by `apps/web`.

This service is intended to run on a Linux machine with an NVIDIA GPU. It keeps rigging out of scope and works with the existing `mixamo_manual` path in `apps/web`.

## What it exposes

```http
GET /health
POST /image-to-3d
GET /outputs/:jobId/:filename
```

`POST /image-to-3d` expects:

```json
{
  "imageUrl": "https://example.com/character.png",
  "outputFormat": "glb"
}
```

It returns:

```json
{
  "jobId": "string",
  "glbUrl": "http://host:8081/outputs/<jobId>/asset.glb",
  "meshUrl": "http://host:8081/outputs/<jobId>/asset.glb",
  "previewUrl": "http://host:8081/outputs/<jobId>/input.png"
}
```

## Requirements

Use the official TRELLIS repo and environment:

- https://github.com/microsoft/TRELLIS

Official repo notes:

- Linux only
- NVIDIA GPU required
- at least 16 GB VRAM recommended
- Conda recommended

## 1. Install TRELLIS on a Linux GPU machine

```bash
git clone --recurse-submodules https://github.com/microsoft/TRELLIS.git
cd TRELLIS
. ./setup.sh --new-env --basic --xformers --flash-attn --diffoctreerast --spconv --mipgaussian --kaolin --nvdiffrast
conda activate trellis
```

Optional sanity check:

```bash
python example.py
```

## 2. Clone this repo on the same machine

```bash
git clone <your-world-gen-repo-url>
cd world-gen
pnpm install
```

## 3. Point the wrapper at the TRELLIS repo

Set these env vars on the Linux GPU machine:

```bash
export TRELLIS_REPO_DIR=/absolute/path/to/TRELLIS
export TRELLIS_MODEL=microsoft/TRELLIS-image-large
export PORT=8081
```

Optional tuning:

```bash
export TRELLIS_TEXTURE_SIZE=1024
export TRELLIS_SIMPLIFY=0.95
export TRELLIS_SEED=1
export TRELLIS_ATTN_BACKEND=flash-attn
export TRELLIS_SPCONV_ALGO=native
```

## 4. Run the service

From the `world-gen` repo:

```bash
pnpm --filter @world-gen/trellis-service dev
```

Health check:

```bash
curl http://localhost:8081/health
```

## 5. Point `apps/web` at the service

In `apps/web/.env.local`:

```env
TRELLIS_SERVICE_URL=http://localhost:8081
```

If `apps/web` runs on a different machine, use the Linux GPU host IP or DNS name instead.

## Mixamo rigging

Keep `apps/web` on the existing manual path:

```text
riggingStrategy = mixamo_manual
```

That means:

1. TRELLIS generates a GLB.
2. You upload that GLB to Mixamo manually.
3. You download the rigged result from Mixamo.
4. You feed the rigged GLB back into your runtime or asset pipeline later.

You do not need `AUTO_RIG_SERVICE_URL` for this mode.
