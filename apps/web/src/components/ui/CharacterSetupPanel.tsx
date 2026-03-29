'use client';

import { useState } from 'react';

interface CharacterSetupPanelProps {
  count: number;
  ideas: string[];
  isSubmitting: boolean;
  isLocked?: boolean;
  error: string | null;
  title?: string;
  description?: string;
  assetPipelineStatus: string | null;
  assetPipelineError: string | null;
  onCountChange: (count: number) => void;
  onIdeaChange: (index: number, value: string) => void;
  onSubmit: () => void;
}

const MAX_CHARACTERS = 4;

const PLACEHOLDERS = [
  'Harry Potter, Yoda, a wise old blacksmith…',
  'Another character…',
  'A third character…',
  'One more…',
];

export function CharacterSetupPanel({
  count,
  ideas,
  isSubmitting,
  isLocked = false,
  error,
  title,
  description,
  assetPipelineStatus,
  assetPipelineError,
  onCountChange,
  onIdeaChange,
  onSubmit,
}: CharacterSetupPanelProps) {
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);

  function addSlot() {
    if (count >= MAX_CHARACTERS || isLocked) return;
    onCountChange(count + 1);
  }

  function removeSlot(index: number) {
    if (count <= 1 || isLocked) return;
    // Shift ideas down to fill the gap
    for (let i = index; i < count - 1; i++) {
      onIdeaChange(i, ideas[i + 1] ?? '');
    }
    onIdeaChange(count - 1, '');
    onCountChange(count - 1);
  }

  const hasAnyIdea = ideas.slice(0, count).some((idea) => idea.trim());

  return (
    <div className="absolute inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center px-4 pointer-events-none">
      <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-zinc-950/95 shadow-2xl p-6 md:p-8 text-white pointer-events-auto">

        {/* Header */}
        <div className="flex flex-col gap-1.5 mb-7">
          <p className="text-xs uppercase tracking-[0.3em] text-white/40">Character Setup</p>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">
            {title ?? 'Who do you want to meet?'}
          </h1>
          {description && (
            <p className="text-sm text-white/50 leading-relaxed mt-1">{description}</p>
          )}
        </div>

        {/* Character slots */}
        <div className="flex flex-col gap-2.5">
          {Array.from({ length: count }, (_, index) => (
            <div
              key={index}
              className={`flex items-center gap-3 rounded-2xl border px-4 py-3 transition-colors ${
                focusedIndex === index
                  ? 'border-indigo-400/50 bg-white/5'
                  : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <span className="text-white/20 text-xs select-none shrink-0">✦</span>
              <input
                type="text"
                value={ideas[index] ?? ''}
                onChange={(e) => onIdeaChange(index, e.target.value)}
                onFocus={() => setFocusedIndex(index)}
                onBlur={() => setFocusedIndex(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && index === count - 1 && count < MAX_CHARACTERS) {
                    e.preventDefault();
                    addSlot();
                  }
                }}
                disabled={isLocked}
                placeholder={PLACEHOLDERS[index] ?? 'Another character…'}
                className="flex-1 bg-transparent text-white placeholder:text-white/20 text-sm outline-none min-w-0"
                autoFocus={index === 0 && count === 1}
              />
              {count > 1 && !isLocked && (
                <button
                  type="button"
                  onClick={() => removeSlot(index)}
                  className="text-white/20 hover:text-white/55 transition-colors text-base leading-none shrink-0 px-0.5"
                  aria-label={`Remove character ${index + 1}`}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Add character */}
        {count < MAX_CHARACTERS && !isLocked && (
          <button
            type="button"
            onClick={addSlot}
            className="mt-2.5 w-full py-2.5 text-sm text-white/25 hover:text-white/55 transition-colors border border-dashed border-white/10 hover:border-white/20 rounded-2xl"
          >
            + Add character
          </button>
        )}

        {/* Error */}
        {error && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {error}
          </div>
        )}

        {/* Asset pipeline status */}
        {(assetPipelineStatus || assetPipelineError) && (
          <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-4 py-3 text-sm">
            <div className="font-medium text-cyan-50">Generated avatar pipeline</div>
            {assetPipelineStatus && (
              <div className="mt-1 text-cyan-100/90">{assetPipelineStatus}</div>
            )}
            {assetPipelineError && (
              <div className="mt-1 text-amber-200">{assetPipelineError}</div>
            )}
          </div>
        )}

        {/* Submit */}
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onSubmit}
            disabled={isSubmitting || isLocked || !hasAnyIdea}
            className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? 'Preparing characters…' : 'Start scene'}
          </button>
        </div>

      </div>
    </div>
  );
}
