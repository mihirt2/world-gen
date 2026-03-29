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
      <div className="bg-black/50 backdrop-blur-sm text-white/70 text-xs px-3 py-2 rounded-xl space-y-1 border border-white/5">
        {mode === 'orbit' ? (
          <>
            <p>
              <span className="text-white/90">🖱 Orbit:</span> drag
              &nbsp;&nbsp;
              <span className="text-white/90">Zoom:</span> scroll
              &nbsp;&nbsp;
              <span className="text-white/90">Pan:</span> right-drag
            </p>
            <p className="text-white/50">Click an NPC to start talking</p>
          </>
        ) : (
          <>
            <p>
              <span className="text-white/90 font-mono">W A S D</span>
              <span className="text-white/50"> / arrows &nbsp;Move&nbsp;&nbsp;&nbsp;</span>
              <span className="text-white/90 font-mono">Mouse</span>
              <span className="text-white/50"> &nbsp;Look</span>
            </p>
            <p className="text-white/50">Click canvas to lock pointer</p>
          </>
        )}
      </div>
    </motion.div>
  );
}
