# App Review Snapshot

## Current Read

This file used to contain a point-in-time bug list from an older app state. The repo has moved since then, so the useful review summary is now the active architectural seams instead of that stale checklist.

## Main Seams To Remember

- The supported prompt-to-scene path is the Python orchestrator plus `/create`; the older TypeScript-only orchestration code still exists in the web app.
- `/create` and `/` are different runtime experiences. The create flow renders compiled manifests, while the home page owns the richer NPC/dialogue sandbox.
- Convex schema and server functions exist, but persistence is not yet the default experience for generated worlds.
- Shared contracts in `packages/scene-schema`, `packages/asset-registry`, and `packages/world-engine` should be treated as the source of truth over older app-local notes.

## Documentation Rule

If a markdown file disagrees with the code, prefer the shared packages and current route handlers.
