import { v } from 'convex/values';
import { query, mutation } from './_generated/server';

// ─── getPlayerState ───────────────────────────────────────────────────────────
// Returns the playerState for a given worldInstanceId + sessionId pair.
export const getPlayerState = query({
  args: {
    worldInstanceId: v.id('worldInstances'),
    sessionId: v.string(),
  },
  handler: async (ctx, { worldInstanceId, sessionId }) => {
    return await ctx.db
      .query('playerStates')
      .withIndex('by_world_session', (q) =>
        q.eq('worldInstanceId', worldInstanceId).eq('sessionId', sessionId)
      )
      .unique();
  },
});

// ─── upsertPlayerState ────────────────────────────────────────────────────────
// Insert or update the playerState for { worldInstanceId, sessionId }.
export const upsertPlayerState = mutation({
  args: {
    worldInstanceId: v.id('worldInstances'),
    sessionId: v.string(),
    position: v.array(v.number()),
    rotation: v.number(),
  },
  handler: async (ctx, { worldInstanceId, sessionId, position, rotation }) => {
    const existing = await ctx.db
      .query('playerStates')
      .withIndex('by_world_session', (q) =>
        q.eq('worldInstanceId', worldInstanceId).eq('sessionId', sessionId)
      )
      .unique();

    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, { position, rotation, updatedAt: now });
      return existing._id;
    } else {
      return await ctx.db.insert('playerStates', {
        worldInstanceId,
        sessionId,
        position,
        rotation,
        updatedAt: now,
      });
    }
  },
});

// ─── logEvent ─────────────────────────────────────────────────────────────────
// Appends a worldEvent to the event log.
export const logEvent = mutation({
  args: {
    worldInstanceId: v.id('worldInstances'),
    sessionId: v.string(),
    eventType: v.string(),
    payload: v.string(),
    timestamp: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert('worldEvents', args);
  },
});
