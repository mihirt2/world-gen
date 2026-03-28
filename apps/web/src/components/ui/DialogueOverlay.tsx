'use client';

import { useState, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCharacterStore } from '@/lib/character/store';
import type { DialogueTurn } from '@/lib/character/types';
import { getArchetype } from '@/lib/character/archetypes';

interface DialogueOverlayProps {
  onPlayerInput: (text: string, instanceId: string) => Promise<void>;
  useMockTTS?: boolean; // use browser TTS instead of Azure
}

export function DialogueOverlay({ onPlayerInput, useMockTTS = true }: DialogueOverlayProps) {
  const activeId = useCharacterStore((s) => s.activeInteractionId);
  const characters = useCharacterStore((s) => s.characters);
  const dialogueHistory = useCharacterStore((s) => s.dialogueHistory);
  const setActiveInteraction = useCharacterStore((s) => s.setActiveInteraction);

  const [textInput, setTextInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isListeningSTT, setIsListeningSTT] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const activeCharacter = activeId ? characters[activeId] : null;
  const history: DialogueTurn[] = activeId ? (dialogueHistory[activeId] ?? []) : [];
  const archetype = activeCharacter ? getArchetype(activeCharacter.archetypeId) : null;

  const handleSubmit = useCallback(
    async (text: string) => {
      if (!text.trim() || !activeId || isProcessing) return;
      setIsProcessing(true);
      setTextInput('');
      try {
        await onPlayerInput(text.trim(), activeId);
      } finally {
        setIsProcessing(false);
        inputRef.current?.focus();
      }
    },
    [activeId, isProcessing, onPlayerInput]
  );

  const handlePushToTalk = useCallback(async () => {
    if (!activeId || isProcessing) return;
    setIsListeningSTT(true);
    try {
      // Dynamically import to avoid SSR issues
      const { listenOnce } = await import('@/lib/voice/azureSpeech');
      await listenOnce({
        onResult: (text) => handleSubmit(text),
        onError: (err) => console.warn('STT error:', err),
        onEnd: () => setIsListeningSTT(false),
      });
    } catch {
      // Azure not configured — tell the user
      setIsListeningSTT(false);
      console.warn('Azure Speech not available; use text input.');
    }
  }, [activeId, isProcessing, handleSubmit]);

  if (!activeId) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 flex flex-col justify-end">
      {/* Close button */}
      <div className="absolute top-4 right-4 pointer-events-auto">
        <button
          onClick={() => setActiveInteraction(null)}
          className="bg-black/60 text-white px-3 py-1.5 rounded text-sm hover:bg-black/80 transition-colors"
        >
          ✕ End Conversation
        </button>
      </div>

      {/* Character name header */}
      <AnimatePresence>
        <motion.div
          key="header"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute top-4 left-1/2 -translate-x-1/2 pointer-events-none"
        >
          <div className="bg-black/70 text-white px-4 py-2 rounded-lg text-sm font-semibold">
            {archetype?.displayName ?? 'Character'}
            {activeCharacter?.isSpeaking && (
              <span className="ml-2 text-green-400 animate-pulse">● speaking</span>
            )}
            {activeCharacter?.isListening && (
              <span className="ml-2 text-purple-400 animate-pulse">● listening</span>
            )}
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Dialogue history */}
      <div className="flex-1 overflow-hidden flex flex-col justify-end px-4 pb-2 max-h-[55vh] pointer-events-auto">
        <div className="overflow-y-auto flex flex-col gap-2 max-h-full pr-1 scrollbar-thin">
          <AnimatePresence initial={false}>
            {history.slice(-10).map((turn, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className={`flex ${turn.role === 'player' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[70%] px-4 py-2 rounded-2xl text-sm leading-relaxed ${
                    turn.role === 'player'
                      ? 'bg-blue-600/90 text-white rounded-br-sm'
                      : 'bg-black/75 text-gray-100 rounded-bl-sm'
                  }`}
                >
                  {turn.role === 'npc' && turn.emotion && (
                    <span className="text-xs text-gray-400 block mb-0.5 italic">
                      [{turn.emotion}]
                    </span>
                  )}
                  {turn.text}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {isProcessing && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex justify-start"
            >
              <div className="bg-black/75 text-gray-400 px-4 py-2 rounded-2xl rounded-bl-sm text-sm">
                <span className="animate-pulse">thinking…</span>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Input bar */}
      <div className="pointer-events-auto px-4 pb-6">
        <div className="bg-black/80 backdrop-blur-sm rounded-2xl flex items-center gap-2 px-3 py-2 border border-white/10">
          {/* Push-to-talk */}
          <button
            onMouseDown={handlePushToTalk}
            disabled={isProcessing || isListeningSTT}
            className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              isListeningSTT
                ? 'bg-purple-500 animate-pulse'
                : 'bg-white/10 hover:bg-white/20'
            } disabled:opacity-40`}
            title="Push to talk"
          >
            {isListeningSTT ? '🔴' : '🎤'}
          </button>

          <input
            ref={inputRef}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit(textInput)}
            placeholder={isProcessing ? 'Waiting for response…' : 'Say something…'}
            disabled={isProcessing}
            className="flex-1 bg-transparent text-white placeholder-white/30 text-sm outline-none disabled:opacity-50"
            autoFocus
          />

          <button
            onClick={() => handleSubmit(textInput)}
            disabled={!textInput.trim() || isProcessing}
            className="shrink-0 text-sm text-white/80 hover:text-white disabled:opacity-30 transition-colors px-1"
          >
            Send
          </button>
        </div>
        <p className="text-center text-white/25 text-xs mt-1.5">
          Enter to send · 🎤 push-to-talk · Esc closes
        </p>
      </div>
    </div>
  );
}
