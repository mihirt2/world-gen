import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import {
  assertFeedbackHealth,
  assertFeedbackRequest,
  type FeedbackRequest,
} from '@world-gen/vllm-feedback-types';
import { getConfig } from './config.js';
import { generateFeedback, streamFeedback } from './feedback.js';

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function writeJson(res: ServerResponse, statusCode: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Length', Buffer.byteLength(payload));
  res.end(payload);
}

export function createAppServer() {
  const config = getConfig();

  return createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const url = req.url ?? '/';

    if (method === 'GET' && url === '/health') {
      writeJson(
        res,
        200,
        assertFeedbackHealth({
          ok: true,
          mode: config.mode,
          model: config.model,
        })
      );
      return;
    }

    if (method === 'POST' && url === '/feedback') {
      try {
        const body = (await readJsonBody(req)) as FeedbackRequest;
        const request = assertFeedbackRequest(body);
        const response = await generateFeedback(request, config);
        writeJson(res, 200, response);
      } catch (error) {
        writeJson(res, 400, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
      return;
    }

    if (method === 'POST' && url === '/feedback/stream') {
      try {
        const body = (await readJsonBody(req)) as FeedbackRequest;
        const request = assertFeedbackRequest(body);

        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');

        await streamFeedback(request, config, (chunk: string) => {
          res.write(chunk);
        });
        res.end();
      } catch (error) {
        writeJson(res, 400, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
      return;
    }

    writeJson(res, 404, { error: 'Not found' });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const config = getConfig();
  const server = createAppServer();
  server.listen(config.port, () => {
    console.info(
      `[vllm-feedback-service] listening on http://127.0.0.1:${config.port} mode=${config.mode} model=${config.model}`
    );
  });
}
