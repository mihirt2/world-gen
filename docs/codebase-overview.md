# Codebase Overview

## Summary

`world-gen` is a monorepo for two connected experiences:

1. a prompt-to-world generation flow
2. an interactive character runtime that can place, render, and talk to characters inside a generated world

The repo combines:

- a Next.js web app
- shared TypeScript packages for schemas, assets, and deterministic world compilation
- a Python orchestrator service
- local microservices for avatar post-processing
- optional persistence through Convex

## Top-Level Structure

```text
world-gen/
├── apps/
│   ├── web/                    # Main Next.js application
│   ├── GUIDE.md               # App-level guide
│   ├── CHARACTER_INTERACTION.md
│   └── ...
├── packages/
│   ├── scene-schema/          # Shared Zod schemas and planning contracts
│   ├── asset-registry/        # Modules, props, render recipes, metadata
│   └── world-engine/          # Deterministic validation and compilation
├── services/
│   ├── orchestrator/          # Python planner/orchestrator service
│   ├── facial-rig-service/    # Local facial rigging microservice
│   └── trellis-service/       # Legacy/self-hosted Trellis wrapper scaffold
├── convex/                    # Persistence schema and mutations
├── docs/                      # Architecture and integration docs
└── tasks/                     # Planning notes, audits, and execution logs
```

## Main Application

The main app lives in:

- [apps/web](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web)

It currently supports two major user-facing flows:

### 1. Interactive Runtime

Main entry:

- [page.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\app\page.tsx)

This route now works in three stages:

1. ask for an environment prompt
2. generate and render that environment
3. ask for characters, then spawn them into that world

Important responsibilities in this file:

- environment-first setup flow
- world generation via `/api/orchestrate`
- character setup and spawn bootstrapping
- character asset pipeline startup
- dialogue request/response flow
- speech playback
- render gating until characters are visible

### 2. World Builder

Main entry:

- [create/page.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\app\create\page.tsx)

This route is the prompt-to-scene builder UI. It:

- collects a world prompt
- calls the orchestrator
- renders the compiled scene manifest
- can capture views and run visual feedback/revision loops

## Core Runtime Components

### Character Rendering and Interaction

- [NPCManager.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\components\npc\NPCManager.tsx)
  Spawns and coordinates all NPCs.

- [NPCCharacter.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\components\npc\NPCCharacter.tsx)
  Per-character movement, facing, interaction state, and ambient wandering.

- [CharacterAvatar.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\components\npc\CharacterAvatar.tsx)
  Avatar loading, placeholder fallback, generated GLB usage, and animation overlays.

- [DialogueOverlay.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\components\ui\DialogueOverlay.tsx)
  Chat UI and active conversation panel.

- [PlayerController.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\components\player\PlayerController.tsx)
  Pointer-lock first-person movement.

### Environment Rendering

- [WorldModuleRenderer.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\components\scene\WorldModuleRenderer.tsx)
  Renders compiled world manifests using procedural Three.js recipes.

- [PhysicsWorld.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\components\world\PhysicsWorld.tsx)
  Physics wrapper and static colliders.

- [NavmeshDebug.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\components\world\NavmeshDebug.tsx)
  Debug visualization for movement/pathing.

## API Routes in the Web App

Important web-side API routes:

- [orchestrate/route.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\app\api\orchestrate\route.ts)
  Proxy to the Python orchestrator.

- [character-setup/route.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\app\api\character-setup\route.ts)
  Turns user character prompts into runtime-safe character definitions.

- [character-pipeline/route.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\app\api\character-pipeline\route.ts)
  Runs the generated-character asset pipeline.

- [generated-avatar/route.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\app\api\generated-avatar\route.ts)
  Same-origin proxy for remote GLB assets.

- [actor-turn/route.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\app\api\actor-turn\route.ts)
  Generates a character’s next dialogue turn.

## Character Pipeline

Character asset generation lives in:

- [character-pipeline](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\lib\character-pipeline)

Current shape:

```text
character prompt
-> character setup
-> prompt generation
-> image generation
-> image-to-3D
-> optional facial rigging
-> optional rigging metadata
-> generated avatar proxy
-> runtime avatar swap
```

Important files:

- [pipeline.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\lib\character-pipeline\pipeline.ts)
- [promptGenerator.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\lib\character-pipeline\promptGenerator.ts)
- [fal.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\lib\character-pipeline\fal.ts)
- [meshy.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\lib\character-pipeline\meshy.ts)
- [facialRigging.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\lib\character-pipeline\facialRigging.ts)
- [cache.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\lib\character-pipeline\cache.ts)

## Shared Packages

### Scene Schema

- [packages/scene-schema](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\packages\scene-schema)

Contains:

- scene draft schemas
- compiled manifest schemas
- planning request/response contracts
- visual review schemas

### Asset Registry

- [packages/asset-registry](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\packages\asset-registry)

Contains the canonical module and prop catalog used by the planner and renderer.

### World Engine

- [packages/world-engine](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\packages\world-engine)

Contains deterministic logic for:

- scene validation
- scene compilation
- planning tools
- geometry/layout transforms

## Services

### Python Orchestrator

- [services/orchestrator](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\services\orchestrator)

This is the planning service used by `/api/orchestrate`.

It is responsible for:

- prompt planning contracts
- provider/model configuration
- planner-facing API routes
- future multi-agent planning orchestration

### Facial Rig Service

- [services/facial-rig-service](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\services\facial-rig-service)

This is a local microservice boundary for post-processing generated character meshes into a more speech-ready form.

It includes:

- HTTP server
- request/response validation
- conversion boundaries
- mock worker mode
- desktop-worker interface for later Reallusion integration

### Trellis Service

- [services/trellis-service](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\services\trellis-service)

Legacy/self-hosted scaffold for TRELLIS. The active default path currently uses hosted image generation plus Meshy instead.

## Persistence

- [convex](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\convex)

Convex is optional. When configured, it is used for:

- world selection/resume
- persistence primitives
- future world/session memory expansion

## Typical Runtime Flow

```text
user enters environment prompt
-> /api/orchestrate
-> Python orchestrator
-> compiled scene manifest
-> world rendered in browser
-> user enters character prompts
-> /api/character-setup
-> runtime NPC spawns
-> /api/character-pipeline
-> generated avatars resolve in background
-> user talks to characters through /api/actor-turn
```

## Development Entry Points

Most common files to start from:

- [page.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\app\page.tsx)
- [create/page.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\app\create\page.tsx)
- [WorldModuleRenderer.tsx](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\components\scene\WorldModuleRenderer.tsx)
- [pipeline.ts](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\apps\web\src\lib\character-pipeline\pipeline.ts)
- [services/orchestrator/README.md](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\services\orchestrator\README.md)
- [services/facial-rig-service/README.md](C:\Users\ishur\OneDrive\Desktop\VS_Code_Projects\world-gen\services\facial-rig-service\README.md)

## Current Design Direction

The project is moving toward a unified experience where:

- the world is generated first
- characters are placed into that generated world
- characters use that world as their conversation context
- generated avatars are improved incrementally in the background

The clean architectural boundary is:

- browser runtime and orchestration in `apps/web`
- deterministic shared logic in `packages/*`
- heavy or external generation work behind service APIs in `services/*`
