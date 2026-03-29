import type { Logger } from './types.js';

function log(level: 'info' | 'warn' | 'error', message: string, meta?: Record<string, unknown>) {
  const payload = meta ? ` ${JSON.stringify(meta)}` : '';
  console[level](`[facial-rig-service] ${message}${payload}`);
}

export function createLogger(): Logger {
  return {
    info(message, meta) {
      log('info', message, meta);
    },
    warn(message, meta) {
      log('warn', message, meta);
    },
    error(message, meta) {
      log('error', message, meta);
    },
  };
}
