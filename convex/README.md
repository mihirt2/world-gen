# Convex Layer

Convex is no longer a placeholder in this repo.

## What Exists

`convex/schema.ts` currently defines tables for:

- `worldTemplates`
- `worldInstances`
- `playerStates`
- `characterInstances`
- `characterMemories`
- `conversationTurns`
- `worldEvents`

Server functions are already present in:

- `convex/worlds.ts`
- `convex/sessions.ts`
- `convex/characters.ts`

## Current Integration

- `apps/web/src/lib/persistence/useWorldSync.ts` uses Convex queries and mutations to sync character state, dialogue turns, and memory.
- The schema is broad enough to support world save/resume, player state, and event logging.

## What Is Still Not Primary

- `/create` does not yet use Convex as its default persistence path.
- World gallery and resume UX are not the main web flow yet.
- The prompt-to-scene pipeline still treats compilation/rendering as the primary concern, with persistence layered on afterward.
