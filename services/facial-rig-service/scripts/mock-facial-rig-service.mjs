import http from 'node:http';
import { randomUUID } from 'node:crypto';

function readJson(req) {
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

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function buildRiggedGlbUrl(glbUrl, requestId) {
  const separator = glbUrl.includes('?') ? '&' : '?';
  return `${glbUrl}${separator}facialRig=${encodeURIComponent(requestId || randomUUID())}`;
}

export function createMockFacialRigServer() {
  return http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      return sendJson(res, 200, { ok: true, service: 'facial-rig-service' });
    }

    if (req.method !== 'POST' || req.url !== '/facial-rig') {
      return sendJson(res, 404, { error: 'Not found' });
    }

    try {
      const payload = await readJson(req);
      if (!payload.glbUrl || typeof payload.glbUrl !== 'string') {
        return sendJson(res, 400, { error: 'glbUrl is required' });
      }

      const requestId =
        typeof payload.requestId === 'string' && payload.requestId.trim()
          ? payload.requestId.trim()
          : randomUUID();

      const requiredMorphTargets = Array.isArray(payload.requiredMorphTargets)
        ? payload.requiredMorphTargets.filter((value) => typeof value === 'string' && value.trim())
        : [];

      const mode =
        requiredMorphTargets.length > 0 ? 'morph_targets' : 'jaw_bone';

      return sendJson(res, 200, {
        riggedGlbUrl: buildRiggedGlbUrl(payload.glbUrl, requestId),
        notes: [
          `Mock facial-rig service accepted ${requestId}.`,
          mode === 'morph_targets'
            ? `Declared speech morph targets: ${requiredMorphTargets.join(', ')}.`
            : 'No explicit speech morph target list provided; falling back to jaw rig metadata.',
        ],
        facialRigId: mode === 'morph_targets' ? 'face_rig_standard_52bs' : 'jaw_rig_basic',
        speechDriveMode: mode,
        jawBoneName: mode === 'jaw_bone' ? 'Jaw' : null,
        supportedVisemeNames: requiredMorphTargets,
      });
    } catch (error) {
      return sendJson(res, 500, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  const port = Number(process.env.PORT || 8083);
  const server = createMockFacialRigServer();
  server.listen(port, () => {
    console.log(`[facial-rig-service] mock server listening on http://127.0.0.1:${port}`);
  });

  function shutdown(signal) {
    server.close(() => {
      console.log(`[facial-rig-service] mock server stopped after ${signal}`);
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
