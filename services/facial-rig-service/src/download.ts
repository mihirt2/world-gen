import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Logger } from './types.js';
import { withRetries } from './retry.js';

export async function downloadFile(
  url: string,
  outputPath: string,
  retries: number,
  timeoutMs: number,
  logger: Logger
): Promise<void> {
  await mkdir(path.dirname(outputPath), { recursive: true });

  await withRetries(async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      logger.info('downloading input asset', { url, outputPath });
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`Download failed with status ${response.status}`);
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      await writeFile(outputPath, buffer);
    } finally {
      clearTimeout(timeout);
    }
  }, retries);
}
