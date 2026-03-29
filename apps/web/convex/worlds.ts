import { v } from 'convex/values';
import { query, mutation } from './_generated/server';

// ─── listWorlds ───────────────────────────────────────────────────────────────
// Returns all worldInstances for a given sessionId, ordered by updatedAt desc.
export const listWorlds = query({
  args: { sessionId: v.string() },
  handler: async (ctx, { sessionId }) => {
    return await ctx.db
      .query('worldInstances')
      .withIndex('by_owner', (q) => q.eq('ownerId', sessionId))
      .order('desc')
      .collect();
  },
});

// ─── getWorld ─────────────────────────────────────────────────────────────────
// Returns a single worldInstance by id.
export const getWorld = query({
  args: { worldInstanceId: v.id('worldInstances') },
  handler: async (ctx, { worldInstanceId }) => {
    return await ctx.db.get(worldInstanceId);
  },
});

// ─── createWorld ──────────────────────────────────────────────────────────────
// Creates a new worldInstance in "draft" status.
export const createWorld = mutation({
  args: {
    templateId: v.optional(v.id('worldTemplates')),
    sessionId: v.string(),
    name: v.string(),
    sceneSpecJson: v.string(),
  },
  handler: async (ctx, { templateId, sessionId, name, sceneSpecJson }) => {
    const now = Date.now();
    return await ctx.db.insert('worldInstances', {
      templateId,
      ownerId: sessionId,
      name,
      sceneSpecJson,
      manifestJson: '',
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    });
  },
});

// ─── updateWorldManifest ──────────────────────────────────────────────────────
// Sets the compiled manifest JSON and marks the world as active.
export const updateWorldManifest = mutation({
  args: {
    worldInstanceId: v.id('worldInstances'),
    manifestJson: v.string(),
  },
  handler: async (ctx, { worldInstanceId, manifestJson }) => {
    await ctx.db.patch(worldInstanceId, {
      manifestJson,
      status: 'active',
      updatedAt: Date.now(),
    });
  },
});

// ─── archiveWorld ─────────────────────────────────────────────────────────────
// Marks a world as archived.
export const archiveWorld = mutation({
  args: { worldInstanceId: v.id('worldInstances') },
  handler: async (ctx, { worldInstanceId }) => {
    await ctx.db.patch(worldInstanceId, {
      status: 'archived',
      updatedAt: Date.now(),
    });
  },
});

// ─── touchWorld ───────────────────────────────────────────────────────────────
// Updates lastPlayedAt and updatedAt to now (called on world resume).
export const touchWorld = mutation({
  args: { worldInstanceId: v.id('worldInstances') },
  handler: async (ctx, { worldInstanceId }) => {
    const now = Date.now();
    await ctx.db.patch(worldInstanceId, {
      lastPlayedAt: now,
      updatedAt: now,
    });
  },
});

// ─── deleteWorld ──────────────────────────────────────────────────────────────
// Hard-deletes a world and all associated records (characters, memories,
// conversation turns, player states, world events).
export const deleteWorld = mutation({
  args: { worldInstanceId: v.id('worldInstances') },
  handler: async (ctx, { worldInstanceId }) => {
    const chars = await ctx.db
      .query('characterInstances')
      .withIndex('by_world', (q) => q.eq('worldInstanceId', worldInstanceId))
      .collect();

    for (const char of chars) {
      const memory = await ctx.db
        .query('characterMemories')
        .withIndex('by_character', (q) => q.eq('characterInstanceId', char._id))
        .unique();
      if (memory) await ctx.db.delete(memory._id);

      const turns = await ctx.db
        .query('conversationTurns')
        .withIndex('by_character', (q) => q.eq('characterInstanceId', char._id))
        .collect();
      for (const turn of turns) await ctx.db.delete(turn._id);

      await ctx.db.delete(char._id);
    }

    const playerStates = await ctx.db
      .query('playerStates')
      .withIndex('by_world_session', (q) => q.eq('worldInstanceId', worldInstanceId))
      .collect();
    for (const ps of playerStates) await ctx.db.delete(ps._id);

    const events = await ctx.db
      .query('worldEvents')
      .withIndex('by_world', (q) => q.eq('worldInstanceId', worldInstanceId))
      .collect();
    for (const ev of events) await ctx.db.delete(ev._id);

    await ctx.db.delete(worldInstanceId);
  },
});
