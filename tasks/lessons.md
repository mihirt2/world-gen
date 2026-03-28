# Lessons

- After any user correction, update this file immediately and reflect the change in the active plan before continuing.
- Build this repo in small, reviewable slices and create a separate commit for each verified chunk so backtracking stays easy.
- Keep the first runnable surface area small: one versioned scene draft, one deterministic compiler path, one preview canvas, one debug panel.
- When subagents produce placeholder or transitional code, normalize it back into the shared package boundaries before treating the slice as done.
- Do not block the first engine milestone on agent orchestration, persistence, characters, or speech.
- Verify with the real workspace commands, not app-local shortcuts: `pnpm test`, `pnpm typecheck`, and `pnpm build`.

