import type http from 'node:http';
import { createFacialRigServer } from './server.js';
import { loadConfig } from './config.js';
import { createLogger } from './logger.js';

interface HealthPayload {
  ok?: boolean;
  service?: string;
}

async function fetchExistingServiceHealth(baseUrl: string): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2000);

  try {
    const response = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return false;

    const payload = (await response.json().catch(() => null)) as HealthPayload | null;
    return Boolean(payload?.ok && payload?.service === 'facial-rig-service');
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

function waitForever(): Promise<never> {
  return new Promise(() => {
    // Intentionally unresolved so Turbo keeps this persistent task alive
    // while reusing an already-running compatible service instance.
  });
}

async function listenOrReuse(server: http.Server, port: number, logger: ReturnType<typeof createLogger>) {
  const baseUrl = `http://127.0.0.1:${port}`;

  await new Promise<void>((resolve, reject) => {
    const onError = async (error: NodeJS.ErrnoException) => {
      server.off('listening', onListening);

      if (error.code !== 'EADDRINUSE') {
        reject(error);
        return;
      }

      const reusable = await fetchExistingServiceHealth(baseUrl);
      if (reusable) {
        logger.info('reusing existing facial-rig-service instance', { url: baseUrl });
        resolve();
        return;
      }

      reject(
        new Error(
          `Port ${port} is already in use by a non-compatible service. Stop the existing process or change FACIAL_RIG_PORT.`
        )
      );
    };

    const onListening = () => {
      server.off('error', onError);
      logger.info('service listening', { url: baseUrl, workerMode: loadConfig().workerMode });
      resolve();
    };

    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port);
  });

  const reusable = await fetchExistingServiceHealth(baseUrl);
  if (reusable && !server.listening) {
    await waitForever();
  }
}

async function main() {
  const config = loadConfig();
  const logger = createLogger();
  const server = createFacialRigServer(config);

  await listenOrReuse(server, config.port, logger);
}

void main();
