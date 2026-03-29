'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import type { FeedbackMode, FeedbackPromptType, FeedbackResponse } from '@world-gen/vllm-feedback-types';

import { PromptPanel } from '@/components/prompt-panel';
import { requestFeedback, streamFeedback } from '@/lib/feedbackClient';
import { useDebouncedValue } from '@/lib/useDebouncedValue';

type PanelStatus = 'idle' | 'debouncing' | 'loading' | 'streaming' | 'ready' | 'error';

interface PanelState {
  prompt: string;
  status: PanelStatus;
  feedback: FeedbackResponse | null;
  error: string | null;
}

const PANEL_ORDER: FeedbackPromptType[] = ['environment', 'character', 'scene_edit'];
const PANEL_COPY: Record<FeedbackPromptType, { title: string; placeholder: string; initialPrompt: string }> = {
  environment: {
    title: 'Environment Prompt',
    placeholder: 'Describe the world, layout, atmosphere, landmark hierarchy, and constraints.',
    initialPrompt:
      'A flood-damaged underground station converted into a rebel hideout, with one bright mural as the anchor, clear player routes, and moody blue emergency light.',
  },
  character: {
    title: 'Character Prompt',
    placeholder: 'Describe personality, voice, role, constraints, and distinct visual behavior.',
    initialPrompt:
      'A young field medic who speaks calmly under pressure, trusts evidence over instinct, and always scans for exits before committing to a plan.',
  },
  scene_edit: {
    title: 'Scene Edit Prompt',
    placeholder: 'Describe the exact edit, what to preserve, and what must not change.',
    initialPrompt:
      'Add a second traversal route behind the central shelter while preserving the lighting mood, main cover arrangement, and mural focal point.',
  },
};

function createInitialPanels(): Record<FeedbackPromptType, PanelState> {
  return {
    environment: { prompt: PANEL_COPY.environment.initialPrompt, status: 'idle', feedback: null, error: null },
    character: { prompt: PANEL_COPY.character.initialPrompt, status: 'idle', feedback: null, error: null },
    scene_edit: { prompt: PANEL_COPY.scene_edit.initialPrompt, status: 'idle', feedback: null, error: null },
  };
}

export function FeedbackWorkbench() {
  const [mode, setMode] = useState<FeedbackMode>('mock');
  const [streaming, setStreaming] = useState(true);
  const [panels, setPanels] = useState<Record<FeedbackPromptType, PanelState>>(createInitialPanels);
  const abortControllersRef = useRef<Record<FeedbackPromptType, AbortController | null>>({
    environment: null,
    character: null,
    scene_edit: null,
  });

  const debouncedEnvironment = useDebouncedValue(panels.environment.prompt, 500);
  const debouncedCharacter = useDebouncedValue(panels.character.prompt, 500);
  const debouncedSceneEdit = useDebouncedValue(panels.scene_edit.prompt, 500);

  const debouncedPrompts = useMemo(
    () => ({
      environment: debouncedEnvironment,
      character: debouncedCharacter,
      scene_edit: debouncedSceneEdit,
    }),
    [debouncedCharacter, debouncedEnvironment, debouncedSceneEdit]
  );

  useEffect(() => {
    for (const promptType of PANEL_ORDER) {
      const prompt = debouncedPrompts[promptType];
      if (!prompt.trim()) {
        continue;
      }

      const abortController = new AbortController();
      abortControllersRef.current[promptType]?.abort();
      abortControllersRef.current[promptType] = abortController;

      const run = async () => {
        try {
          setPanels((current) => ({
            ...current,
            [promptType]: {
              ...current[promptType],
              status: streaming ? 'streaming' : 'loading',
              error: null,
            },
          }));

          const request = {
            promptType,
            prompt,
            context: 'Background UI feedback prototype',
            mode,
            stream: streaming,
          } as const;

          const feedback = streaming
            ? await streamFeedback(request, abortController.signal)
            : await requestFeedback(request, abortController.signal);

          if (abortController.signal.aborted) {
            return;
          }

          setPanels((current) => ({
            ...current,
            [promptType]: {
              ...current[promptType],
              status: 'ready',
              feedback,
              error: null,
            },
          }));
        } catch (error) {
          if (abortController.signal.aborted) {
            return;
          }

          setPanels((current) => ({
            ...current,
            [promptType]: {
              ...current[promptType],
              status: 'error',
              error: error instanceof Error ? error.message : 'Feedback request failed.',
            },
          }));
        }
      };

      void run();
    }

    return () => {
      for (const promptType of PANEL_ORDER) {
        abortControllersRef.current[promptType]?.abort();
      }
    };
  }, [debouncedPrompts, mode, streaming]);

  const updatePrompt = (promptType: FeedbackPromptType, prompt: string) => {
    abortControllersRef.current[promptType]?.abort();
    setPanels((current) => ({
      ...current,
      [promptType]: {
        ...current[promptType],
        prompt,
        status: prompt.trim() ? 'debouncing' : 'idle',
        error: null,
      },
    }));
  };

  return (
    <main className="prototype-shell">
      <header className="hero">
        <p className="hero__eyebrow">vLLM Feedback Prototype</p>
        <h1>Debounced background feedback for prompt authoring</h1>
        <p className="hero__body">
          This isolated prototype runs three independent prompt loops for environment, character, and scene edits.
          It can talk to a local mock backend or a remote OpenAI-compatible vLLM server using
          <code> Qwen2.5-VL-72B-Instruct</code>.
        </p>
        <p className="hero__meta">
          Intended flow: prototype UI -&gt; local feedback service -&gt; local or remote vLLM endpoint.
        </p>
      </header>

      <section className="workbench-controls" aria-label="Feedback Controls">
        <div className="workbench-control">
          <label htmlFor="feedback-mode">Mode</label>
          <select id="feedback-mode" value={mode} onChange={(event) => setMode(event.target.value as FeedbackMode)}>
            <option value="mock">Mock</option>
            <option value="vllm">Local vLLM</option>
          </select>
        </div>
        <label className="workbench-toggle">
          <input type="checkbox" checked={streaming} onChange={(event) => setStreaming(event.target.checked)} />
          Stream partial feedback when practical
        </label>
      </section>

      <section className="prompt-grid">
        {PANEL_ORDER.map((promptType) => (
          <PromptPanel
            key={promptType}
            title={PANEL_COPY[promptType].title}
            promptType={promptType}
            prompt={panels[promptType].prompt}
            placeholder={PANEL_COPY[promptType].placeholder}
            status={panels[promptType].status}
            feedback={panels[promptType].feedback}
            error={panels[promptType].error}
            onChange={(value) => updatePrompt(promptType, value)}
          />
        ))}
      </section>
    </main>
  );
}
