# App Progress Snapshot

## Status: 2026-03-28

The app is beyond the original single-scene sandbox phase.

## Landed

- Next.js 16 + React 19 web app
- shared `@world-gen/scene-schema`, `@world-gen/asset-registry`, and `@world-gen/world-engine` packages wired into the app
- template-driven manifest renderer on `/create`
- Python orchestrator proxy path through `/api/orchestrate`
- deterministic planning-tool bridge through `/api/tools/execute`
- four world families in the registry
- character dialogue/voice sandbox on `/`
- Convex schema and server functions for worlds, sessions, characters, memory, and events

## Current Architecture Split

- `/create` is the prompt-to-scene product path
- `/` is the richer character/runtime sandbox

Those two surfaces share packages, but they are still not a single unified runtime.

## Still Open

- make prompt-generated worlds and character systems converge on one runtime path
- wire Convex into the `/create` save/resume flow instead of keeping it mostly sidecar
- retire or clearly demote the legacy TypeScript-only scene orchestration path
- keep the markdown/docs layer aligned with the shared-package contracts as they evolve
