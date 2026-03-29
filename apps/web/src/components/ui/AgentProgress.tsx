'use client';

import { useEffect, useState } from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PlannerEvent {
  stage: string;
  progress: number;
  message: string;
  data: Record<string, unknown>;
}

interface AgentStage {
  id: string;
  label: string;
  icon: string;
  status: 'pending' | 'active' | 'done' | 'error';
  message?: string;
  durationMs?: number;
}

interface AgentProgressProps {
  events: PlannerEvent[];
  prompt: string;
  elapsed: number; // ms since start
  showSceneSnapshot?: boolean;
}

type SceneSnapshot = {
  scene_id?: string;
  world_family?: string;
  layout?: {
    modules?: Array<{ instance_id?: string; module_id?: string }>;
    connections?: Array<{ from?: string; to?: string }>;
  };
  props?: Array<{ prop_id?: string; anchor_ref?: string }>;
  modules?: Array<{ instance_id?: string; module_id?: string }>;
};

// ─── Stage definitions ────────────────────────────────────────────────────────

const STAGE_DEFS: { id: string; label: string; icon: string; matchStages: string[] }[] = [
  { id: 'intent', label: 'Understanding prompt', icon: '◈', matchStages: ['intent'] },
  { id: 'director', label: 'Director reasoning', icon: '◆', matchStages: ['k2_drafting', 'k2_done'] },
  { id: 'preflight', label: 'Preflight repairs', icon: '◇', matchStages: ['preflight', 'preflight_done'] },
  { id: 'builder', label: 'Builder refining', icon: '▣', matchStages: ['hermes_start', 'hermes_thinking', 'hermes_tool', 'hermes_iteration'] },
  { id: 'compile', label: 'Compiling scene', icon: '◎', matchStages: ['compiled'] },
  {
    id: 'seer',
    label: 'Seer visual review',
    icon: '◉',
    matchStages: ['seer_start', 'seer_review', 'seer_reasoner', 'seer_iteration', 'seer_done'],
  },
];

function deriveStages(events: PlannerEvent[]): AgentStage[] {
  const stages: AgentStage[] = STAGE_DEFS.map((d) => ({
    id: d.id,
    label: d.label,
    icon: d.icon,
    status: 'pending' as const,
  }));

  for (const ev of events) {
    let matchedStage = false;

    for (let i = 0; i < STAGE_DEFS.length; i++) {
      if (STAGE_DEFS[i].matchStages.includes(ev.stage)) {
        matchedStage = true;
        // Mark all previous stages as done
        for (let j = 0; j <= i; j++) {
          if (j < i && stages[j].status !== 'done') {
            stages[j].status = 'done';
          }
        }
        // Mark current as active (or done if it's a completion event)
        const isDone = ev.stage.endsWith('_done') || ev.stage === 'compiled';
        stages[i].status = isDone ? 'done' : 'active';
        stages[i].message = ev.message;
        if (ev.data.duration_ms) {
          stages[i].durationMs = ev.data.duration_ms as number;
        }
        break;
      }
    }

    if (ev.stage === 'complete') {
      const lastTrackedStage = [...stages]
        .reverse()
        .find((stage) => stage.status === 'active' || stage.status === 'done');
      if (lastTrackedStage) {
        lastTrackedStage.status = 'done';
        lastTrackedStage.message = ev.message || lastTrackedStage.message;
      }
      continue;
    }

    if (ev.stage === 'error') {
      const lastActive = stages.findIndex((s) => s.status === 'active');
      if (lastActive >= 0) stages[lastActive].status = 'error';
      continue;
    }

    if (!matchedStage && stages.every((stage) => stage.status === 'pending')) {
      stages[0].status = 'active';
      stages[0].message = ev.message;
    }
  }

  return stages;
}

// ─── Tool call feed ───────────────────────────────────────────────────────────

function ToolFeed({ events }: { events: PlannerEvent[] }) {
  const toolEvents = events.filter((e) => e.stage === 'hermes_tool');
  if (toolEvents.length === 0) return null;

  return (
    <div className="mt-3 space-y-1">
      {toolEvents.map((ev, i) => {
        const ok = ev.data.ok as boolean;
        return (
          <div key={i} className="flex items-center gap-2 text-xs">
            <span className={ok ? 'text-emerald-400' : 'text-amber-400'}>
              {ok ? '✓' : '✗'}
            </span>
            <span className="text-white/50 font-mono">
              {ev.data.tool_name as string}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Intent tags ──────────────────────────────────────────────────────────────

function IntentTags({ events }: { events: PlannerEvent[] }) {
  const intentEvent = events.find((e) => e.stage === 'intent');
  if (!intentEvent) return null;

  const { world_family, mood_tags, environment_tags, complexity } = intentEvent.data as {
    world_family?: string;
    mood_tags?: string[];
    environment_tags?: string[];
    complexity?: string;
  };

  const tags = [
    ...(world_family ? [world_family] : []),
    ...(mood_tags ?? []).slice(0, 3),
    ...(environment_tags ?? []).slice(0, 2),
    ...(complexity ? [complexity] : []),
  ];

  if (tags.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5 mt-3">
      {tags.map((tag) => (
        <span
          key={tag}
          className="px-2 py-0.5 rounded-full text-[10px] font-medium
                     bg-white/5 text-white/40 border border-white/8"
        >
          {tag.replace(/_/g, ' ')}
        </span>
      ))}
    </div>
  );
}

function extractLatestSnapshot(events: PlannerEvent[]): { label: string; snapshot: SceneSnapshot } | null {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]!;
    const data = event.data as {
      draft?: SceneSnapshot;
      manifest?: SceneSnapshot;
      response?: { compiled_manifest?: SceneSnapshot; director_turn?: { draft?: SceneSnapshot } };
    };

    if (data.manifest) {
      return { label: 'Compiled scene', snapshot: data.manifest };
    }
    if (data.draft) {
      return { label: 'Current draft', snapshot: data.draft };
    }
    if (data.response?.compiled_manifest) {
      return { label: 'Compiled scene', snapshot: data.response.compiled_manifest };
    }
    if (data.response?.director_turn?.draft) {
      return { label: 'Current draft', snapshot: data.response.director_turn.draft };
    }
  }

  return null;
}

function SceneSnapshotPanel({ events }: { events: PlannerEvent[] }) {
  const snapshotEntry = extractLatestSnapshot(events);
  if (!snapshotEntry) return null;

  const snapshot = snapshotEntry.snapshot;
  const modules = snapshot.layout?.modules ?? snapshot.modules ?? [];
  const connections = snapshot.layout?.connections ?? [];
  const props = snapshot.props ?? [];

  return (
    <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] uppercase tracking-[0.28em] text-white/35">
          {snapshotEntry.label}
        </p>
        <p className="text-[10px] text-white/35">
          {snapshot.scene_id ?? 'scene'}
        </p>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-white/70">
          <p className="text-[10px] uppercase tracking-[0.2em] text-white/35">Family</p>
          <p className="mt-1">{snapshot.world_family ?? 'unknown'}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-white/70">
          <p className="text-[10px] uppercase tracking-[0.2em] text-white/35">Modules</p>
          <p className="mt-1">{modules.length}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-white/70">
          <p className="text-[10px] uppercase tracking-[0.2em] text-white/35">Props</p>
          <p className="mt-1">{props.length}</p>
        </div>
      </div>
      <pre className="mt-3 max-h-56 overflow-auto rounded-xl border border-white/10 bg-black/25 p-3 text-[11px] leading-relaxed text-white/65">
        {JSON.stringify(
          {
            scene_id: snapshot.scene_id,
            world_family: snapshot.world_family,
            modules: modules.map((module) => ({
              instance_id: module.instance_id,
              module_id: module.module_id,
            })),
            connections,
            props,
          },
          null,
          2,
        )}
      </pre>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function AgentProgress({
  events,
  prompt,
  elapsed,
  showSceneSnapshot = false,
}: AgentProgressProps) {
  const stages = deriveStages(events);
  const lastEvent = events[events.length - 1];
  const progress = lastEvent?.progress ?? 0;
  const isComplete = lastEvent?.stage === 'complete';
  const isError = lastEvent?.stage === 'error';

  // Animated dots
  const [dots, setDots] = useState('');
  useEffect(() => {
    if (isComplete || isError) return;
    const id = setInterval(() => {
      setDots((d) => (d.length >= 3 ? '' : d + '.'));
    }, 400);
    return () => clearInterval(id);
  }, [isComplete, isError]);

  return (
    <div className="absolute inset-0 flex items-center justify-center z-10">
      <div className="w-full max-w-md px-6">
        {/* Progress bar */}
        <div className="h-1 rounded-full bg-white/5 overflow-hidden mb-6">
          <div
            className="h-full rounded-full transition-all duration-700 ease-out"
            style={{
              width: `${Math.max(progress * 100, 2)}%`,
              background: isError
                ? '#ef4444'
                : 'linear-gradient(90deg, #6366f1 0%, #818cf8 50%, #a78bfa 100%)',
            }}
          />
        </div>

        {/* Stage list */}
        <div className="space-y-2.5">
          {stages.map((stage) => (
            <div
              key={stage.id}
              className={`flex items-start gap-3 transition-opacity duration-300 ${
                stage.status === 'pending' ? 'opacity-25' : 'opacity-100'
              }`}
            >
              {/* Status indicator */}
              <div className="w-5 h-5 flex items-center justify-center flex-shrink-0 mt-0.5">
                {stage.status === 'active' && (
                  <div className="w-3 h-3 rounded-full bg-indigo-400 animate-pulse" />
                )}
                {stage.status === 'done' && (
                  <span className="text-emerald-400 text-xs">✓</span>
                )}
                {stage.status === 'error' && (
                  <span className="text-red-400 text-xs">✗</span>
                )}
                {stage.status === 'pending' && (
                  <span className="text-white/20 text-xs">{stage.icon}</span>
                )}
              </div>

              {/* Label + message */}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span
                    className={`text-sm font-medium ${
                      stage.status === 'active'
                        ? 'text-white'
                        : stage.status === 'done'
                          ? 'text-white/60'
                          : stage.status === 'error'
                            ? 'text-red-400'
                            : 'text-white/30'
                    }`}
                  >
                    {stage.label}
                    {stage.status === 'active' ? dots : ''}
                  </span>
                  {stage.durationMs != null && (
                    <span className="text-white/20 text-[10px] font-mono">
                      {stage.durationMs >= 1000
                        ? `${(stage.durationMs / 1000).toFixed(1)}s`
                        : `${stage.durationMs}ms`}
                    </span>
                  )}
                </div>
                {stage.message && stage.status !== 'pending' && (
                  <p className="text-white/35 text-xs mt-0.5 truncate">
                    {stage.message}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Intent tags */}
        <IntentTags events={events} />

        {/* Tool call feed */}
        <ToolFeed events={events} />

        {/* Scene snapshots */}
        {showSceneSnapshot ? <SceneSnapshotPanel events={events} /> : null}

        {/* Elapsed time + prompt */}
        <div className="mt-6 flex items-center justify-between">
          <p className="text-white/15 text-[10px] font-mono">
            {(elapsed / 1000).toFixed(1)}s
          </p>
          <p className="text-white/15 text-[10px] truncate max-w-[200px]">
            &ldquo;{prompt}&rdquo;
          </p>
        </div>
      </div>
    </div>
  );
}
