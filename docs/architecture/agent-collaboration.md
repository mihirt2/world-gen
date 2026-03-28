# Agent Collaboration Boundaries

## Goal
The system should allow multiple model roles to collaborate over typed scene data without letting them mutate the runtime directly. The collaboration model must stay constrained enough for validation, testing, and debugging.

## Roles

### Director
The director parses user intent and proposes an initial `SceneSpecDraft`.

Responsibilities:
- translate prompt intent into a scene draft
- choose module-level composition
- apply high-level spatial reasoning
- revise the draft after critique

### Critic
The critic scores the draft against a rubric.

Responsibilities:
- identify structural issues
- identify prompt mismatches
- flag density or readability problems
- propose bounded revisions

### Validator
The validator is deterministic code, not a model.

Responsibilities:
- schema checks
- asset existence checks
- connector and anchor compatibility
- connectivity checks
- budget enforcement

### Compiler
The compiler is deterministic code.

Responsibilities:
- resolve module transforms
- allocate anchors
- produce a runtime manifest
- keep output stable for identical input

### Actor Model
The actor model is out of scope for the first milestone. It will later handle dialogue and embodied scene behaviors, but not the initial scene DSL pipeline.

## Boundary Rules
- Models can propose structured data only.
- Models cannot author arbitrary runtime code.
- Deterministic code owns validation and compilation.
- The compiler may transform accepted drafts, but it may not reinterpret invalid intent into a different scene.
- The runtime consumes manifests, not raw model output.

## Allowed Artifacts
- `PromptIntent`
- `SceneSpecDraft`
- `CritiqueReport`
- `ValidationIssue`
- `CompiledSceneManifest`

## Disallowed Artifacts
- ad hoc code snippets
- runtime components generated on the fly
- untyped JSON blobs that bypass validation
- direct mutation of live world state by model output

## Iteration Loop
1. Director produces draft
2. Validator checks draft
3. Critic scores draft
4. Director revises draft
5. Compiler resolves accepted draft
6. Runtime renders manifest

The initial implementation should cap planning iterations so the system cannot loop forever.

## Tooling Contract
The tool layer for future agent integration should expose only typed, bounded operations such as:
- fetch asset metadata
- inspect scene schema
- validate draft
- compile draft
- list validation errors
- request preview regeneration

It should not expose file system write access to model roles.

## Initial Scope Rules
For the first build:
- Characters are out of scope
- Speech is out of scope
- Persistence is out of scope
- Multi-agent self-modification is out of scope
- The only required output is a valid compiled scene manifest and a renderable preview

## What Success Looks Like
- A prompt can be converted into a structured draft
- The draft can be rejected or accepted deterministically
- The critic can improve quality without changing system guarantees
- The runtime can render the final manifest predictably
