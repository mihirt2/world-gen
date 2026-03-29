import { NextRequest, NextResponse } from 'next/server';

const DEFAULT_ALLOWED_HOST_PATTERNS = ['assets.meshy.ai', '.meshy.ai', '127.0.0.1', 'localhost'];
const GLB_CONTENT_TYPES = [
  'model/gltf-binary',
  'model/gltf+json',
  'application/octet-stream',
  'binary/octet-stream',
];

function getAllowedHostPatterns(): string[] {
  const configured = process.env.GENERATED_AVATAR_ALLOWED_HOSTS
    ?.split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  return configured?.length ? configured : DEFAULT_ALLOWED_HOST_PATTERNS;
}

function isAllowedHost(hostname: string): boolean {
  const normalizedHostname = hostname.toLowerCase();
  return getAllowedHostPatterns().some((pattern) => {
    if (pattern.startsWith('.')) {
      return normalizedHostname.endsWith(pattern);
    }
    return normalizedHostname === pattern;
  });
}

function getSourceUrl(req: NextRequest): URL | null {
  const source = req.nextUrl.searchParams.get('source')?.trim();
  if (!source) {
    return null;
  }

  try {
    const url = new URL(source);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    if (!isAllowedHost(url.hostname)) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function isLikelyGlbResponse(source: URL, contentType: string | null): boolean {
  const normalizedContentType = contentType?.toLowerCase() ?? '';
  if (GLB_CONTENT_TYPES.some((candidate) => normalizedContentType.includes(candidate))) {
    return true;
  }

  return source.pathname.toLowerCase().endsWith('.glb');
}

async function fetchRemoteAvatar(source: URL, method: 'GET' | 'HEAD'): Promise<Response> {
  return fetch(source, {
    cache: 'no-store',
    method,
  });
}

export async function HEAD(req: NextRequest) {
  const source = getSourceUrl(req);
  if (!source) {
    return new NextResponse(null, { status: 400 });
  }

  try {
    let upstream = await fetchRemoteAvatar(source, 'HEAD');
    if (!upstream.ok && (upstream.status === 404 || upstream.status === 405)) {
      const fallback = await fetchRemoteAvatar(source, 'GET');
      if (fallback.ok) {
        upstream = fallback;
      }
    }
    return new NextResponse(null, {
      status: upstream.ok ? 200 : upstream.status,
      headers: {
        'Cache-Control': 'no-store',
        'Content-Type':
          upstream.headers.get('content-type') ?? 'model/gltf-binary',
        'Content-Length': upstream.headers.get('content-length') ?? '0',
      },
    });
  } catch (error) {
    console.error('[generated-avatar] HEAD proxy failed:', error);
    return new NextResponse(null, { status: 502 });
  }
}

export async function GET(req: NextRequest) {
  const source = getSourceUrl(req);
  if (!source) {
    return NextResponse.json(
      { error: 'source query param is required and must match an allowed host' },
      { status: 400 }
    );
  }

  try {
    const upstream = await fetchRemoteAvatar(source, 'GET');
    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream avatar fetch failed: ${upstream.status}` },
        { status: upstream.status }
      );
    }

    const contentType = upstream.headers.get('content-type');
    if (!isLikelyGlbResponse(source, contentType)) {
      console.error('[generated-avatar] GET proxy rejected non-GLB upstream response', {
        source: source.toString(),
        contentType,
      });
      return NextResponse.json(
        { error: `Upstream avatar response was not a GLB: ${contentType ?? 'unknown content type'}` },
        { status: 502 }
      );
    }

    if (!upstream.body) {
      return NextResponse.json(
        { error: 'Upstream avatar response body was empty' },
        { status: 502 }
      );
    }

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': contentType ?? 'model/gltf-binary',
        'Cache-Control': 'public, max-age=300',
        'Content-Length': upstream.headers.get('content-length') ?? '',
        ETag: upstream.headers.get('etag') ?? '',
        'Last-Modified': upstream.headers.get('last-modified') ?? '',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[generated-avatar] GET proxy failed:', message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
