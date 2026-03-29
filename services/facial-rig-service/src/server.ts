import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './config.js';
import { createLogger } from './logger.js';
import { SpawnCommandRunner } from './conversion/runner.js';
import { validateFacialRigRequest } from './api/validation.js';
import { processFacialRigRequest } from './pipeline.js';
import { formatError } from './errors.js';

async function readJson(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

export function createFacialRigServer(config = loadConfig()): http.Server {
  const logger = createLogger();
  const runner = new SpawnCommandRunner();

  return http.createServer(async (req, res) => {
    if (!req.url) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }

    const url = new URL(req.url, `http://127.0.0.1:${config.port}`);

    if (req.method === 'GET' && url.pathname === '/health') {
      sendJson(res, 200, {
        ok: true,
        service: 'facial-rig-service',
        workerMode: config.workerMode,
      });
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname.startsWith('/outputs/')) {
      const relativePath = url.pathname.replace(/^\/outputs\//, '');
      const outputPath = path.join(config.outputDir, relativePath);
      try {
        const stats = await access(outputPath).then(async () => {
          const { stat } = await import('node:fs/promises');
          return stat(outputPath);
        });

        res.writeHead(200, {
          'Content-Type': 'model/gltf-binary',
          'Cache-Control': 'public, max-age=60',
          'Content-Length': String(stats.size),
        });
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        createReadStream(outputPath).pipe(res);
        return;
      } catch {
        sendJson(res, 404, { error: 'Output not found' });
        return;
      }
    }

    if (req.method !== 'POST' || url.pathname !== '/facial-rig') {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }

    try {
      const body = await readJson(req);
      const request = validateFacialRigRequest(body);
      const response = await processFacialRigRequest(request, config, runner, logger);
      sendJson(res, 200, response);
    } catch (error) {
      sendJson(res, 400, { error: formatError(error) });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = loadConfig();
  const logger = createLogger();
  const server = createFacialRigServer(config);
  server.listen(config.port, () => {
    logger.info('service listening', {
      url: `http://127.0.0.1:${config.port}`,
      workerMode: config.workerMode,
    });
  });
}
