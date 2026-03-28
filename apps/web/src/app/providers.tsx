'use client';

import { ConvexProvider, ConvexReactClient } from 'convex/react';

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL ?? '';

// Only instantiate the client when a URL is actually configured.
// An empty string passed to ConvexReactClient would throw at runtime.
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

export function Providers({ children }: { children: React.ReactNode }) {
  if (!convex) {
    // Convex not configured — render children without the provider.
    // Hooks that call useQuery/useMutation must guard against this with 'skip'.
    return <>{children}</>;
  }
  return <ConvexProvider client={convex}>{children}</ConvexProvider>;
}
