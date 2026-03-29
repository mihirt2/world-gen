#!/usr/bin/env python3
"""
Standalone agent loop tracer.
Hits /plan and pretty-prints every stage of the pipeline.

Usage (from repo root):
  python tools/trace_plan.py "moonlit forest with a wizard companion"
  python tools/trace_plan.py "castle with a knight guard" --url http://localhost:8000

Requires: orchestrator running (cd services/orchestrator && uv run uvicorn app.main:app --reload)
          web app running (pnpm dev) — for tool bridge
"""

import json
import sys
import time
import urllib.request
from urllib.error import URLError

# rich is optional — falls back to plain print if not installed
try:
    from rich.console import Console
    from rich.panel import Panel

    HAS_RICH = True
    console = Console()
except ImportError:
    HAS_RICH = False
    console = None  # type: ignore[assignment]


# ---------------------------------------------------------------------------
# HTTP helpers
# ---------------------------------------------------------------------------

def _get(url: str, timeout: int = 10) -> dict:
    with urllib.request.urlopen(url, timeout=timeout) as resp:
        return json.loads(resp.read())


def _post(url: str, payload: dict, timeout: int = 120) -> dict:
    data = json.dumps(payload).encode()
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read())


# ---------------------------------------------------------------------------
# Formatting helpers
# ---------------------------------------------------------------------------

def _ms(latencies: dict, key: str) -> str:
    val = latencies.get(key)
    return f"{val:.0f}ms" if val is not None else "—"


def _tool_rows(tool_results: list) -> list[tuple[str, str, str]]:
    """Returns (status_char, tool_name, extra_info) per result."""
    rows = []
    for tr in tool_results:
        name = tr.get("tool_name", "?")
        ok = tr.get("ok", False)
        payload = tr.get("payload", {})
        n_issues = len(payload.get("issues", []))
        if name == "compile_scene" and ok:
            extra = "compiled!"
        elif n_issues:
            extra = f"{n_issues} issue{'s' if n_issues != 1 else ''}"
        else:
            extra = ""
        rows.append(("✓" if ok else "✗", name, extra))
    return rows


# ---------------------------------------------------------------------------
# Rich renderer
# ---------------------------------------------------------------------------

def _render_rich(data: dict) -> None:
    dt = data.get("director_turn", {})
    intent = dt.get("intent", {})
    draft = dt.get("draft", {})
    tool_results = data.get("tool_results", [])
    trace = data.get("planner_trace", {}) or {}
    latencies = trace.get("stage_latencies_ms", {})
    compiled = data.get("compiled_manifest")
    issues = data.get("validation_issues", [])

    # ── Header ──────────────────────────────────────────────────────────────
    console.print()
    console.rule(f"[bold cyan]PLAN TRACE  {trace.get('request_id', '')}")

    # ── Intent ──────────────────────────────────────────────────────────────
    env = ", ".join(intent.get("environment_tags", [])) or "—"
    mood = ", ".join(intent.get("mood_tags", [])) or "—"
    motifs = ", ".join(intent.get("object_motifs", [])) or "—"
    console.print(Panel(
        f"[bold]{intent.get('prompt', '')}[/bold]\n\n"
        f"env:        [green]{env}[/green]\n"
        f"mood:       [yellow]{mood}[/yellow]\n"
        f"motifs:     [blue]{motifs}[/blue]\n"
        f"tone:       {intent.get('interaction_tone') or '—'}   "
        f"complexity: {intent.get('complexity', '?')}",
        title="PROMPT → INTENT",
        border_style="cyan",
    ))

    # ── K2 Draft ─────────────────────────────────────────────────────────────
    modules = draft.get("layout", {}).get("modules", [])
    module_chain = " → ".join(m["module_id"] for m in modules) or "—"
    props = [p["prop_id"] for p in draft.get("props", [])]
    atm = draft.get("atmosphere", {})
    connections = draft.get("layout", {}).get("connections", [])
    conn_str = "  ".join(
        f"{c.get('from', '?')} ↔ {c.get('to', '?')}" for c in connections
    ) or "—"
    k2_time = _ms(latencies, "k2_generate_draft")
    director_model = trace.get("director_model") or "[dim]not configured[/dim]"
    console.print(Panel(
        f"scene_id:    [bold]{draft.get('scene_id', '?')}[/bold]   "
        f"family: [bold]{draft.get('world_family', '?')}[/bold]\n"
        f"modules:     {module_chain}\n"
        f"connections: {conn_str}\n"
        f"props:       {', '.join(props) or '—'}\n"
        f"atmosphere:  {atm.get('skybox', '?')} / {atm.get('lighting', '?')}   "
        f"fog={atm.get('fog_density', '?')}",
        title=f"K2 DRAFT  [{k2_time}]  {director_model}",
        border_style="blue",
    ))

    # ── K2 Thinking ──────────────────────────────────────────────────────────
    k2_thinking = trace.get("k2_thinking")
    if k2_thinking:
        # Truncate very long thinking blocks in the terminal — full text in response JSON
        display_thinking = k2_thinking if len(k2_thinking) <= 2000 else k2_thinking[:2000] + "\n[dim]... (truncated — full thinking in planner_trace.k2_thinking)[/dim]"
        console.print(Panel(
            f"[dim]{display_thinking}[/dim]",
            title="K2 THINKING",
            border_style="dim blue",
        ))

    # ── Preflight ────────────────────────────────────────────────────────────
    preflight = trace.get("preflight_actions", [])
    preflight_time = _ms(latencies, "preflight_total")
    if preflight:
        console.print(Panel(
            "\n".join(f"  ✓ [yellow]{a}[/yellow]" for a in preflight),
            title=f"PREFLIGHT  [{preflight_time}]",
            border_style="dim",
        ))
    else:
        console.print(f"  [dim]preflight: no repairs needed  [{preflight_time}][/dim]")

    # ── Hermes tool loop ─────────────────────────────────────────────────────
    hermes_time = _ms(latencies, "hermes_total")
    refiner_model = trace.get("refiner_model") or "[dim]not configured[/dim]"
    n_turns = trace.get("iteration_count", 0)

    if tool_results:
        lines = []
        for status, name, extra in _tool_rows(tool_results):
            color = "green" if status == "✓" else "red"
            extra_str = f"  [dim]{extra}[/dim]" if extra else ""
            lines.append(f"  [{color}]{status}[/{color}] {name}{extra_str}")
        console.print(Panel(
            "\n".join(lines),
            title=f"HERMES TOOL LOOP  [{hermes_time}]  {n_turns} turn{'s' if n_turns != 1 else ''}  {refiner_model}",
            border_style="magenta",
        ))
    else:
        console.print(f"  [dim]hermes: no tool calls (provider not configured?)[/dim]")

    # ── Validation issues ────────────────────────────────────────────────────
    if issues:
        issue_lines = []
        for i in issues[:10]:
            sev = i.get("severity", "?")
            color = "red" if sev == "error" else "yellow"
            issue_lines.append(f"  [{color}]✗ [{sev}][/{color}] {i.get('message', '?')}")
        if len(issues) > 10:
            issue_lines.append(f"  [dim]... and {len(issues) - 10} more[/dim]")
        console.print(Panel("\n".join(issue_lines), title="VALIDATION ISSUES", border_style="red"))

    # ── Result ───────────────────────────────────────────────────────────────
    total_ms = (
        latencies.get("k2_generate_draft", 0)
        + latencies.get("preflight_total", 0)
        + latencies.get("hermes_total", 0)
    )
    if compiled:
        status_str = "[bold green]✓ COMPILED[/bold green]"
        manifest_line = (
            f"manifest:     {len(compiled.get('modules', []))} modules  "
            f"{len(compiled.get('props', []))} props  "
            f"{len(compiled.get('characters', []))} NPCs"
        )
    else:
        status_str = "[bold red]✗ NOT COMPILED[/bold red]"
        manifest_line = ""

    console.print(Panel(
        f"status:       {status_str}\n"
        f"termination:  {trace.get('termination_reason', '?')}\n"
        f"turns:        {n_turns}\n"
        f"total time:   {total_ms:.0f}ms\n"
        + (manifest_line if manifest_line else ""),
        title="RESULT",
        border_style="green" if compiled else "red",
    ))

    notes = dt.get("notes")
    if notes:
        console.print(f"[dim]{notes}[/dim]\n")


# ---------------------------------------------------------------------------
# Plain text renderer (fallback if rich not installed)
# ---------------------------------------------------------------------------

def _render_plain(data: dict) -> None:
    W = 60
    SEP = "─" * W

    dt = data.get("director_turn", {})
    intent = dt.get("intent", {})
    draft = dt.get("draft", {})
    tool_results = data.get("tool_results", [])
    trace = data.get("planner_trace", {}) or {}
    latencies = trace.get("stage_latencies_ms", {})
    compiled = data.get("compiled_manifest")
    issues = data.get("validation_issues", [])

    print(f"\n{'=' * W}")
    print(f"PLAN TRACE  {trace.get('request_id', '')}")
    print(f"{'=' * W}")

    print(f"\nPROMPT:  {intent.get('prompt', '')}")
    print(f"  env:   {', '.join(intent.get('environment_tags', [])) or '—'}")
    print(f"  mood:  {', '.join(intent.get('mood_tags', [])) or '—'}")
    print(f"  motifs:{', '.join(intent.get('object_motifs', [])) or '—'}")

    modules = draft.get("layout", {}).get("modules", [])
    props = [p["prop_id"] for p in draft.get("props", [])]
    atm = draft.get("atmosphere", {})
    k2_time = _ms(latencies, "k2_generate_draft")
    print(f"\n{SEP}")
    print(f"K2 DRAFT  [{k2_time}]  {trace.get('director_model') or 'not configured'}")
    print(f"  scene:   {draft.get('scene_id', '?')}  family: {draft.get('world_family', '?')}")
    print(f"  modules: {' → '.join(m['module_id'] for m in modules) or '—'}")
    print(f"  props:   {', '.join(props) or '—'}")
    print(f"  sky:     {atm.get('skybox', '?')} / {atm.get('lighting', '?')}")

    k2_thinking = trace.get("k2_thinking")
    if k2_thinking:
        print(f"\n{SEP}")
        print("K2 THINKING")
        display = k2_thinking if len(k2_thinking) <= 1500 else k2_thinking[:1500] + "\n... (truncated)"
        for line in display.splitlines():
            print(f"  {line}")

    preflight = trace.get("preflight_actions", [])
    preflight_time = _ms(latencies, "preflight_total")
    print(f"\n{SEP}")
    if preflight:
        print(f"PREFLIGHT  [{preflight_time}]")
        for a in preflight:
            print(f"  ✓ {a}")
    else:
        print(f"PREFLIGHT  [{preflight_time}]  no repairs needed")

    if tool_results:
        hermes_time = _ms(latencies, "hermes_total")
        n_turns = trace.get("iteration_count", 0)
        print(f"\n{SEP}")
        print(f"HERMES LOOP  [{hermes_time}]  {n_turns} turns  {trace.get('refiner_model') or 'not configured'}")
        for status, name, extra in _tool_rows(tool_results):
            extra_str = f"  ({extra})" if extra else ""
            print(f"  {status} {name}{extra_str}")

    if issues:
        print(f"\n{SEP}")
        print("VALIDATION ISSUES")
        for i in issues[:10]:
            print(f"  ✗ [{i.get('severity', '?')}] {i.get('message', '?')}")

    total_ms = (
        latencies.get("k2_generate_draft", 0)
        + latencies.get("preflight_total", 0)
        + latencies.get("hermes_total", 0)
    )
    print(f"\n{SEP}")
    print(f"RESULT: {'✓ compiled' if compiled else '✗ not compiled'}  [{trace.get('termination_reason', '?')}]  {total_ms:.0f}ms total")
    if compiled:
        print(
            f"  {len(compiled.get('modules', []))} modules  "
            f"{len(compiled.get('props', []))} props  "
            f"{len(compiled.get('characters', []))} NPCs"
        )

    notes = dt.get("notes")
    if notes:
        print(f"\n  {notes}")
    print()


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def main() -> None:
    args = sys.argv[1:]
    url = "http://localhost:8000"
    dump_file: str | None = None

    # Parse flags
    if "--url" in args:
        idx = args.index("--url")
        url = args[idx + 1]
        args = args[:idx] + args[idx + 2:]

    if "--dump" in args:
        idx = args.index("--dump")
        dump_file = args[idx + 1]
        args = args[:idx] + args[idx + 2:]

    if not args:
        print("Usage: python tools/trace_plan.py \"your scene prompt\" [--url http://...] [--dump out.json]")
        sys.exit(1)

    prompt = " ".join(args)

    # Health check
    try:
        health = _get(f"{url}/health")
    except URLError:
        msg = (
            f"Orchestrator not running at {url}\n"
            "Start it with:\n"
            "  cd services/orchestrator && uv run uvicorn app.main:app --reload"
        )
        if HAS_RICH:
            console.print(f"[bold red]ERROR:[/bold red] {msg}")
        else:
            print(f"ERROR: {msg}")
        sys.exit(1)

    providers = health.get("providers", {})
    if providers.get("k2_think"):
        provider = "k2_think"
    elif providers.get("openrouter"):
        provider = "openrouter"
    else:
        provider = "stub"
        warn = "No LLM providers configured in orchestrator .env — running in stub mode"
        if HAS_RICH:
            console.print(f"[yellow]WARNING:[/yellow] {warn}")
        else:
            print(f"WARNING: {warn}")

    if HAS_RICH:
        console.print(f"\nSending to orchestrator [dim](provider: {provider})[/dim] ...", end=" ")
    else:
        print(f"Sending to orchestrator (provider: {provider}) ...", end=" ", flush=True)

    t0 = time.time()
    try:
        data = _post(f"{url}/plan", {"prompt": prompt, "provider": provider, "max_iterations": 3})
    except URLError as exc:
        print(f"\nERROR: {exc}")
        sys.exit(1)
    elapsed = time.time() - t0

    if dump_file:
        with open(dump_file, "w") as f:
            json.dump(data, f, indent=2)
        print(f"Raw response saved to {dump_file}")

    if HAS_RICH:
        console.print(f"[bold]done[/bold] in {elapsed:.1f}s")
        _render_rich(data)
    else:
        print(f"done in {elapsed:.1f}s")
        _render_plain(data)


if __name__ == "__main__":
    main()
