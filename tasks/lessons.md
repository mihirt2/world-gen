# Lessons

- After any user correction, update this file immediately and reflect the change in the active plan before continuing.
- Leave helper dump files like `dump_code.py` and similar scratch artifacts untouched unless the user explicitly asks to remove or commit them.
- While the user is editing in parallel, treat newly changed files as live collaborator work: inspect before touching, avoid reverting, and keep the current slice focused on the runtime path the user asked to verify.
- When the user prioritizes practical product behavior over broad test debt, make the real `/create` prompt-to-UI smoke the primary acceptance check and treat unrelated type/test failures as secondary noise unless they block the live path.
- Re-ground the repo on the latest `HEAD` before starting a major implementation slice; do not execute against stale assumptions after teammates or other agents have landed updates.
- Use subagents aggressively for large slices, but keep the main thread responsible for the contract, integration, and verification story.
- Keep `tasks/todo.md` current as the execution ledger so chunk boundaries, verification, and remaining work stay explicit.
- When API keys are configured, verify important pipeline changes with bounded real smoke tests in addition to local unit/type/build checks.
- Before trusting live evals, restart long-lived local services that are not running in reload mode and clear corrupted Next dev cache state if route behavior diverges from the repo.
- Design the render/runtime layer around reusable structural categories (navigable core, boundary/background dressing, mid-size props, micro props, interactives, atmosphere) instead of one-off scene assets so agents can compose scenes in real time without hardcoded frontend branches.
- Build this repo in small, reviewable slices and create a separate commit for each verified chunk so backtracking stays easy.
- Pause at clean slice boundaries before starting the next chunk so the user can push and resolve teammate conflicts.
- Keep the first runnable surface area small: one fixture scene draft, one deterministic compiler path, one preview canvas, one debug panel.
- When subagents produce placeholder or transitional code, normalize it back into the shared package boundaries before treating the slice as done.
- Do not block the first engine milestone on agent orchestration, persistence, characters, or speech.
- Verify with the real workspace commands, not app-local shortcuts: `pnpm test`, `pnpm typecheck`, and `pnpm build`.
- When the user asks to debug the agent pipeline end to end, do not stop at backend planner traces; run the real `/create` web path too and inspect both planner/tool traces and the browser-only render/seer phase.
- When the user explicitly rejects iteration caps for the agent loop, remove the user-facing cap instead of just tuning the number upward; keep safety via timeouts or stall detection, not tiny fixed turn counts.
