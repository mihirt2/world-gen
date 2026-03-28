# Architecture Snapshot

## What Is Strong

- The repo has real shared-package boundaries now. Scene schemas, registry metadata, and deterministic engine behavior are not app-local guesses anymore.
- `/create` uses an actual orchestrator/tool loop instead of only local mock orchestration.
- The renderer consumes explicit `render_plan` data, which is a much cleaner contract than asset-specific frontend branching.
- The character sandbox on `/` is substantial: actor-turn generation, voice hooks, player/NPC runtime, and debug helpers are all present.

## What Is Still Split

- Generated worlds and the richer character runtime are still separate user paths.
- Convex persistence exists at the schema/function layer, but it is not yet the default generated-world UX.
- The repo still contains both Python-first and web-local orchestration code, which makes docs drift easy if they are not kept tight.

## Practical Conclusion

The project is no longer "just a DSL prototype" and no longer "just a character sandbox." It is a hybrid codebase with a real prompt-to-scene pipeline, a separate embodied-runtime sandbox, and the shared contracts needed to eventually merge the two.
