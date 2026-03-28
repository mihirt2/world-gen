# Runtime Engine Architecture

## Purpose
This project is a constrained 3D runtime engine for reusable, prompt-driven scene composition. The engine should behave like a small game engine specialized for scene layout, deterministic validation, compiled runtime manifests, and a browser-based preview shell.

The initial build is intentionally narrow:
- No character runtime yet
- No voice, speech, or lip sync yet
- No live persistence or realtime sync yet
- No arbitrary model-written runtime code

The first milestone is the deterministic path:
`prompt -> intent -> scene DSL draft -> validation -> compiled manifest -> rendered preview`

## System Boundaries

### 1. Scene Planning
The planning layer converts user intent into a typed scene draft. It may be powered by models, but it must only emit structured data.

### 2. Validation
Validation is deterministic. It must reject invalid assets, malformed connections, impossible placements, and budget violations.

### 3. Compilation
The compiler transforms an accepted draft into a runtime manifest. It resolves modules, transforms, anchors, and presentation settings.

### 4. Preview Runtime
The browser runtime renders the compiled manifest using reusable components. For the first slice, placeholder geometry is acceptable as long as the structure is faithful to the manifest.

### 5. Asset Registry
The asset registry is the source of truth for available modules, props, anchors, connector definitions, and metadata.

## Core Invariants
- Models do not write executable runtime code on every prompt.
- Every accepted scene must be representable as typed data.
- The same input draft must compile to the same manifest.
- Invalid scenes must fail with readable, actionable errors.
- The preview runtime must consume compiled manifests, not raw prompt output.

## Initial Module Split

### `packages/scene-schema`
Shared types and schema definitions for drafts, manifests, validation issues, and supporting metadata.

### `packages/asset-registry`
Catalog of reusable modules and props, plus helpers for lookup and compatibility checks.

### `packages/world-engine`
Deterministic validation, layout resolution, anchor allocation, budgeting, and compilation.

### `apps/web`
Next.js runtime that renders scenes and exposes a debug surface for manifest and validation state.

### `services/orchestrator`
Later-stage service for model calls, planning loops, and draft refinement. Not required for the first milestone.

## Runtime Flow
1. User enters a prompt or selects a scene preset.
2. The planning layer produces a `SceneSpecDraft`.
3. Validation checks the draft against the asset registry and engine rules.
4. The compiler produces a `CompiledSceneManifest`.
5. The web client renders the compiled manifest.
6. The debug panel exposes validation and compilation state.

## What Must Be Built First
- Scene DSL schema and versioning
- Deterministic validator
- Deterministic compiler
- Basic preview runtime
- Task tracking and status docs

## What Must Wait
- Characters
- Dialogue
- Speech
- Convex persistence
- Realtime sync
- Navmesh generation
- Multi-agent refinement loops beyond a typed contract

## Acceptance Criteria for the First Milestone
- A scene can be described entirely in typed DSL data
- Invalid drafts are rejected before rendering
- Valid drafts compile into a stable manifest
- The browser can render a placeholder version of that manifest
- Debug output explains what happened and why
