'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export function SceneTitle({
  visible = true,
  title = 'Moonlit Forest',
  eyebrow = 'World',
  subtitle = 'Press F for first-person mode',
}: {
  visible?: boolean;
  title?: string;
  eyebrow?: string;
  subtitle?: string;
}) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (!visible) {
      setIsVisible(false);
      return;
    }
    setIsVisible(true);
    const timer = setTimeout(() => setIsVisible(false), 3000);
    return () => clearTimeout(timer);
  }, [visible]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: -14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.98 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
          className="fixed left-1/2 top-5 -translate-x-1/2 pointer-events-none z-30 px-4"
        >
          <div className="min-w-[260px] rounded-2xl border border-white/10 bg-black/45 px-6 py-3 text-center shadow-2xl backdrop-blur-md">
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08 }}
              className="text-[10px] uppercase tracking-[0.34em] text-white/45"
            >
              {eyebrow}
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.16 }}
              className="mt-1 text-white text-3xl font-semibold tracking-[0.08em] drop-shadow-lg md:text-4xl"
            >
              {title}
            </motion.h1>
            {subtitle ? (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.45, delay: 0.3 }}
                className="mt-2 text-[11px] uppercase tracking-[0.24em] text-white/50"
              >
                {subtitle}
              </motion.p>
            ) : null}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
