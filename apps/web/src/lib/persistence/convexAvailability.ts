import { api } from '../../../../../convex/_generated/api';

export const hasGeneratedConvexApi = Boolean(
  (api as { worlds?: Record<string, unknown>; characters?: Record<string, unknown> }).worlds
    ?.listWorlds &&
    (api as { worlds?: Record<string, unknown>; characters?: Record<string, unknown> }).worlds
      ?.createWorld &&
    (api as { worlds?: Record<string, unknown>; characters?: Record<string, unknown> }).worlds
      ?.touchWorld &&
    (api as { worlds?: Record<string, unknown>; characters?: Record<string, unknown> }).characters
      ?.getCharacters &&
    (api as { worlds?: Record<string, unknown>; characters?: Record<string, unknown> }).characters
      ?.upsertCharacter
);
