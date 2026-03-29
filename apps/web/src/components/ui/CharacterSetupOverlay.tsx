'use client';

import { AnimatePresence, motion } from 'framer-motion';

export interface CharacterSetupDraft {
  id: string;
  prompt: string;
}

interface CharacterSetupOverlayProps {
  open: boolean;
  drafts: CharacterSetupDraft[];
  maxCharacters?: number;
  isSubmitting: boolean;
  error: string | null;
  onCountChange: (count: number) => void;
  onDraftChange: (id: string, prompt: string) => void;
  onSubmit: () => void;
  onUseDefaults: () => void;
}

export function CharacterSetupOverlay({
  open,
  drafts,
  maxCharacters = 4,
  isSubmitting,
  error,
  onCountChange,
  onDraftChange,
  onSubmit,
  onUseDefaults,
}: CharacterSetupOverlayProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/75 z-50"
          />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="fixed inset-x-0 top-[8vh] mx-auto z-50 w-[min(760px,calc(100vw-2rem))] rounded-3xl border border-white/10 bg-zinc-950/95 p-6 shadow-2xl backdrop-blur"
          >
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-[0.25em] text-cyan-300/70">
                Character Setup
              </p>
              <h2 className="text-2xl font-semibold text-white">
                Choose who appears in this world
              </h2>
              <p className="max-w-2xl text-sm leading-6 text-white/65">
                Pick how many characters you want, then either name a recognizable movie or TV
                character or describe a brand-new one. The runtime generates a system prompt for
                each character so they know how to act, what content they come from, and how to
                stay in character during voice and chat interaction.
              </p>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <label className="text-sm text-white/70" htmlFor="character-count">
                Character count
              </label>
              <select
                id="character-count"
                value={drafts.length}
                onChange={(event) => onCountChange(Number(event.target.value))}
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none"
              >
                {Array.from({ length: maxCharacters }, (_, index) => index + 1).map((count) => (
                  <option key={count} value={count} className="bg-zinc-900">
                    {count}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-5 grid gap-4">
              {drafts.map((draft, index) => (
                <label
                  key={draft.id}
                  className="block rounded-2xl border border-white/10 bg-white/5 p-4"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium text-white">
                      Character {index + 1}
                    </span>
                    <span className="text-xs text-white/35">
                      Known character or original concept
                    </span>
                  </div>
                  <textarea
                    value={draft.prompt}
                    onChange={(event) => onDraftChange(draft.id, event.target.value)}
                    rows={3}
                    placeholder={
                      index === 0
                        ? 'Example: Princess Leia from Star Wars, strategic, calm under pressure, still in rebel-leader mode.'
                        : 'Example: A new original character: a suspicious biomechanical archivist who speaks softly and remembers everything.'
                    }
                    className="w-full resize-none rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none placeholder:text-white/25"
                  />
                </label>
              ))}
            </div>

            {error && (
              <p className="mt-4 rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                {error}
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onUseDefaults}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/75 transition-colors hover:bg-white/10 hover:text-white"
              >
                Use demo characters
              </button>
              <button
                type="button"
                disabled={isSubmitting || drafts.some((draft) => !draft.prompt.trim())}
                onClick={onSubmit}
                className="rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-medium text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? 'Generating characters...' : 'Start world'}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
