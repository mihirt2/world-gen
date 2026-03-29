'use client';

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

const MIN_CHARACTERS = 1;
const MAX_CHARACTERS = 4;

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
  return (
    <div className="absolute inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center px-4">
      <div className="w-full max-w-3xl rounded-3xl border border-white/10 bg-zinc-950/95 shadow-2xl p-6 md:p-8 text-white">
        <div className="flex flex-col gap-2">
          <p className="text-xs uppercase tracking-[0.3em] text-white/40">
            Character Setup
          </p>
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">
            {title ?? 'Choose who you want to meet'}
          </h1>
          <p className="text-sm md:text-base text-white/65 max-w-2xl leading-relaxed">
            {description ?? `Pick how many characters you want in the scene, then enter either a
            recognizable movie or TV character, or describe a brand-new original
            character. The runtime will turn each entry into a system prompt that
            controls how the character behaves in conversation. It can also kick
            off the 2D-to-3D asset pipeline in the background for generated avatars
            after you press start.`}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <span className="text-sm text-white/70">How many characters?</span>
          <div className="flex gap-2">
            {Array.from({ length: MAX_CHARACTERS }, (_, index) => index + 1).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => onCountChange(value)}
                disabled={isLocked}
                className={`h-10 w-10 rounded-full border text-sm transition-colors ${
                  count === value
                    ? 'border-indigo-400 bg-indigo-500/20 text-white'
                    : 'border-white/10 bg-white/5 text-white/60 hover:bg-white/10'
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {Array.from({ length: Math.max(count, MIN_CHARACTERS) }, (_, index) => (
            <label
              key={index}
              className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/5 p-4"
            >
              <span className="text-sm font-medium text-white/80">
                Character {index + 1}
              </span>
              <textarea
                value={ideas[index] ?? ''}
                onChange={(event) => onIdeaChange(index, event.target.value)}
                disabled={isLocked}
                placeholder={
                  index === 0
                    ? 'Example: Wednesday Addams from Netflix, dry humor, unsettlingly observant'
                    : 'Example: A retired sci-fi pilot who misses the stars and hides it with jokes'
                }
                rows={4}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/25 outline-none focus:border-indigo-400"
              />
              <p className="text-xs text-white/35 leading-relaxed">
                Enter a known character or an original description. The system prompt
                will capture their voice, tone, and constraints.
              </p>
            </label>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {error}
          </div>
        )}

        {(assetPipelineStatus || assetPipelineError) && (
          <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-100">
            <div className="font-medium text-cyan-50">Generated avatar pipeline</div>
            {assetPipelineStatus && <div className="mt-1 text-cyan-100/90">{assetPipelineStatus}</div>}
            {assetPipelineError && <div className="mt-1 text-amber-200">{assetPipelineError}</div>}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <p className="text-xs text-white/35 max-w-xl">
            Current runtime limits: the scene stays on this first screen until the
            requested characters become visible, while generated 3D assets can still
            continue refining behind the scenes afterward.
          </p>
          <button
            type="button"
            onClick={onSubmit}
            disabled={isSubmitting || isLocked}
            className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? 'Preparing characters...' : 'Start scene'}
          </button>
        </div>
      </div>
    </div>
  );
}
