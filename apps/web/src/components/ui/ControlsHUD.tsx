'use client';

import { motion } from 'framer-motion';

interface ControlsHUDProps {
  mode: 'orbit' | 'fps';
  hideWhenTalking?: boolean;
  activeConversation?: boolean;
  visible?: boolean;
}

export function ControlsHUD({
  mode,
  hideWhenTalking,
  activeConversation,
  visible = true,
}: ControlsHUDProps) {
  if (!visible) return null;
  if (hideWhenTalking && activeConversation) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6, delay: 0.5 }}
      className="fixed top-4 left-4 z-40 pointer-events-none"
    >
      <div className="bg-black/40 backdrop-blur-sm text-white/50 text-[11px] px-3 py-2 rounded-xl border border-white/5 space-y-0.5">
        {mode === 'orbit' ? (
          <>
            <p className="text-white/65">drag · scroll · right-drag</p>
            <p>click an NPC to talk</p>
          </>
        ) : (
          <>
            <p className="text-white/65 font-mono">W A S D · mouse</p>
            <p>click to lock pointer</p>
          </>
        )}
      </div>
    </motion.div>
  );
}
