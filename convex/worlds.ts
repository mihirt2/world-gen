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

// ─── saveWorldScene ───────────────────────────────────────────────────────────
// Persists the current prompt/draft payload plus an optional compiled manifest.
export const saveWorldScene = mutation({
  args: {
    worldInstanceId: v.id('worldInstances'),
    sceneSpecJson: v.string(),
    manifestJson: v.optional(v.string()),
  },
  handler: async (ctx, { worldInstanceId, sceneSpecJson, manifestJson }) => {
    const now = Date.now();
    await ctx.db.patch(worldInstanceId, {
      sceneSpecJson,
      ...(manifestJson !== undefined
        ? {
            manifestJson,
            status: manifestJson ? 'active' : 'draft',
          }
        : {}),
      updatedAt: now,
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
