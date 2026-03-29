'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCharacterStore } from '@/lib/character/store';
import type { DialogueTurn } from '@/lib/character/types';
import { getArchetype } from '@/lib/character/archetypes';

interface DialogueOverlayProps {
  onPlayerInput: (text: string, instanceId: string) => Promise<void>;
  useMockTTS?: boolean;
}

export function DialogueOverlay({ onPlayerInput, useMockTTS = true }: DialogueOverlayProps) {
  const activeId = useCharacterStore((s) => s.activeInteractionId);
  const characters = useCharacterStore((s) => s.characters);
  const dialogueHistory = useCharacterStore((s) => s.dialogueHistory);
  const setActiveInteraction = useCharacterStore((s) => s.setActiveInteraction);
  const setListening = useCharacterStore((s) => s.setListening);

  const [textInput, setTextInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isListeningSTT, setIsListeningSTT] = useState(false);
  const [sttError, setSttError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hasAzureSpeechKey = Boolean(process.env.NEXT_PUBLIC_AZURE_SPEECH_KEY);
  const hasAzureSpeechRegion = Boolean(process.env.NEXT_PUBLIC_AZURE_SPEECH_REGION);
  const hasAzureSpeech = Boolean(
    hasAzureSpeechKey && hasAzureSpeechRegion
  );

  const activeCharacter = activeId ? characters[activeId] : null;
  const history: DialogueTurn[] = activeId ? (dialogueHistory[activeId] ?? []) : [];
  const archetype = activeCharacter ? getArchetype(activeCharacter.archetypeId) : null;

  useEffect(() => {
    if (!sttError) return;
    console.warn('[DialogueOverlay] sttError', sttError);
  }, [sttError]);

  const handleSubmit = useCallback(
    async (text: string) => {
      if (!text.trim() || !activeId || isProcessing) return;
      setSttError(null);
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
    if (!activeId || isProcessing || !hasAzureSpeech) {
      console.warn('[DialogueOverlay] MIC blocked before start', {
        activeId,
        isProcessing,
        hasAzureSpeech,
        hasAzureSpeechKey,
        hasAzureSpeechRegion,
      });
      return;
    }
    const activeState = useCharacterStore.getState();
    const { cancelSpeech, listenOnce } = await import('@/lib/voice/azureSpeech');

    console.debug('[DialogueOverlay] Starting microphone capture', {
      activeId,
      archetypeId: activeState.characters[activeId]?.archetypeId ?? null,
    });

    cancelSpeech();
    Object.keys(activeState.characters).forEach((instanceId) => {
      activeState.setSpeaking(instanceId, false);
      activeState.setListening(instanceId, false);
      activeState.clearBlendshapes(instanceId);
    });

    setIsListeningSTT(true);
    setSttError(null);
    setListening(activeId, true);
    try {
      await listenOnce({
        onResult: (text) => {
          console.debug('[DialogueOverlay] STT result', { text });
          handleSubmit(text);
        },
        onError: (err) => {
          console.warn('[DialogueOverlay] STT error callback', err);
          setSttError(err);
        },
        onEnd: () => {
          console.debug('[DialogueOverlay] Microphone capture ended');
          setIsListeningSTT(false);
          setListening(activeId, false);
        },
      });
    } catch (error) {
      console.error('[DialogueOverlay] listenOnce threw', error);
      setIsListeningSTT(false);
      setListening(activeId, false);
      setSttError('Azure Speech is not available. Use text input instead.');
    }
  }, [
    activeId,
    handleSubmit,
    hasAzureSpeech,
    hasAzureSpeechKey,
    hasAzureSpeechRegion,
    isProcessing,
    setListening,
  ]);

  void useMockTTS;

  if (!activeId) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end pointer-events-none">
      <AnimatePresence>
        <motion.div
          key="header"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute top-4 left-1/2 -translate-x-1/2 pointer-events-auto"
        >
          <div className="bg-black/70 text-white px-4 py-2 rounded-full text-sm font-semibold flex items-center gap-3">
            <span>
              {activeCharacter?.displayName ?? archetype?.displayName ?? 'Character'}
            </span>
            {activeCharacter?.isSpeaking && (
              <span className="text-green-400 animate-pulse text-xs">speaking</span>
            )}
            {activeCharacter?.isListening && (
              <span className="text-purple-400 animate-pulse text-xs">listening</span>
            )}
            <button
              onClick={() => setActiveInteraction(null)}
              className="ml-1 text-white/50 hover:text-white transition-colors leading-none"
              aria-label="End conversation"
            >
              ✕
            </button>
          </div>
        </motion.div>
      </AnimatePresence>

      <div className="flex-1 overflow-hidden flex flex-col justify-end px-4 pb-2 max-h-[55vh] pointer-events-auto">
        <div className="overflow-y-auto flex flex-col gap-2 max-h-full pr-1 scrollbar-thin">
          <AnimatePresence initial={false}>
            {history.slice(-10).map((turn) => (
              <motion.div
                key={`${turn.role}-${turn.timestamp}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className={`flex ${turn.role === 'player' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[70%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                    turn.role === 'player'
                      ? 'bg-indigo-600/90 text-white rounded-br-sm'
                      : 'bg-white/10 text-white rounded-bl-sm'
                  }`}
                >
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
              <div className="bg-white/10 text-white/50 px-4 py-2.5 rounded-2xl rounded-bl-sm text-sm flex gap-1 items-center">
                <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-white/40 animate-bounce [animation-delay:300ms]" />
              </div>
            </motion.div>
          )}
        </div>
      </div>

      <div className="pointer-events-auto px-4 pb-6">
        <div className="bg-black/70 backdrop-blur-md rounded-2xl flex items-center gap-2 px-3 py-2.5 border border-white/10">
          {hasAzureSpeech && (
            <button
              onClick={handlePushToTalk}
              disabled={isProcessing || isListeningSTT}
              className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                isListeningSTT ? 'bg-purple-500/80 animate-pulse' : 'bg-white/8 hover:bg-white/15'
              } disabled:opacity-40`}
              aria-label={isListeningSTT ? 'Listening' : 'Push to talk'}
            >
              <span className="text-base">{isListeningSTT ? '●' : '🎤'}</span>
            </button>
          )}

          <input
            ref={inputRef}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit(textInput)}
            placeholder={isProcessing ? 'Waiting…' : 'Say something…'}
            disabled={isProcessing}
            className="flex-1 bg-transparent text-white placeholder-white/25 text-sm outline-none disabled:opacity-50"
            autoFocus
          />

          <button
            onClick={() => handleSubmit(textInput)}
            disabled={!textInput.trim() || isProcessing}
            className="shrink-0 w-7 h-7 rounded-full bg-indigo-500/80 hover:bg-indigo-400 disabled:opacity-0 transition-all flex items-center justify-center"
            aria-label="Send"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M6 10V2M6 2L2 6M6 2L10 6" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
        <p className="text-center text-white/20 text-[11px] mt-1.5">
          ↵ send · esc close{hasAzureSpeech ? ' · 🎤 voice' : ''}
        </p>
        {sttError && (
          <p className="text-center text-amber-300/80 text-xs mt-1">
            {sttError}
          </p>
        )}
      </div>
    </div>
  );
}
