import { v } from 'convex/values';
import { query, mutation } from './_generated/server';

// ─── getCharacters ────────────────────────────────────────────────────────────
// Returns all characterInstances for a given worldInstanceId.
export const getCharacters = query({
  args: { worldInstanceId: v.id('worldInstances') },
  handler: async (ctx, { worldInstanceId }) => {
    return await ctx.db
      .query('characterInstances')
      .withIndex('by_world', (q) => q.eq('worldInstanceId', worldInstanceId))
      .collect();
  },
});

// ─── upsertCharacter ─────────────────────────────────────────────────────────
// Insert or update a characterInstance by { worldInstanceId, instanceId }.
export const upsertCharacter = mutation({
  args: {
    worldInstanceId: v.id('worldInstances'),
    instanceId: v.string(),
    archetypeId: v.string(),
    spawnAnchor: v.string(),
    position: v.array(v.number()),
    trust: v.number(),
    tension: v.number(),
    mood: v.string(),
    sceneRole: v.string(),
  },
  handler: async (ctx, args) => {
    const { worldInstanceId, instanceId, ...fields } = args;

    const existing = await ctx.db
      .query('characterInstances')
      .withIndex('by_world_instance', (q) =>
        q.eq('worldInstanceId', worldInstanceId).eq('instanceId', instanceId)
      )
      .unique();

    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, { ...fields, updatedAt: now });
      return existing._id;
    } else {
      return await ctx.db.insert('characterInstances', {
        worldInstanceId,
        instanceId,
        ...fields,
        updatedAt: now,
      });
    }
  },
});

// ─── getMemory ────────────────────────────────────────────────────────────────
// Returns the characterMemories record for a given characterInstanceId.
export const getMemory = query({
  args: { characterInstanceId: v.id('characterInstances') },
  handler: async (ctx, { characterInstanceId }) => {
    return await ctx.db
      .query('characterMemories')
      .withIndex('by_character', (q) => q.eq('characterInstanceId', characterInstanceId))
      .unique();
  },
});

// ─── updateMemory ─────────────────────────────────────────────────────────────
// Upsert the characterMemories record (entries array, summary, lastSummarizedAt).
export const updateMemory = mutation({
  args: {
    characterInstanceId: v.id('characterInstances'),
    worldInstanceId: v.id('worldInstances'),
    entries: v.array(v.string()),
    summary: v.string(),
    lastSummarizedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const { characterInstanceId, worldInstanceId, entries, summary, lastSummarizedAt } = args;

    const existing = await ctx.db
      .query('characterMemories')
      .withIndex('by_character', (q) => q.eq('characterInstanceId', characterInstanceId))
      .unique();

    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, { entries, summary, lastSummarizedAt, updatedAt: now });
      return existing._id;
    } else {
      return await ctx.db.insert('characterMemories', {
        characterInstanceId,
        worldInstanceId,
        entries,
        summary,
        lastSummarizedAt,
        updatedAt: now,
      });
    }
  },
});

// ─── addConversationTurn ──────────────────────────────────────────────────────
// Appends a single conversationTurn to the log.
export const addConversationTurn = mutation({
  args: {
    worldInstanceId: v.id('worldInstances'),
    characterInstanceId: v.id('characterInstances'),
    sessionId: v.string(),
    role: v.union(v.literal('player'), v.literal('npc')),
    text: v.string(),
    emotion: v.optional(v.string()),
    timestamp: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert('conversationTurns', args);
  },
});

// ─── getConversationHistory ───────────────────────────────────────────────────
// Returns the last N conversationTurns for a characterInstanceId, newest last.
export const getConversationHistory = query({
  args: {
    characterInstanceId: v.id('characterInstances'),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { characterInstanceId, limit = 20 }) => {
    const turns = await ctx.db
      .query('conversationTurns')
      .withIndex('by_character', (q) => q.eq('characterInstanceId', characterInstanceId))
      .order('desc')
      .take(limit);

    // Return in chronological order (oldest first)
    return turns.reverse();
  },
});

// ─── getWorldConversationHistory ──────────────────────────────────────────────
// Returns all conversation turns for a world, grouped by characterInstanceId.
// Used to bulk-restore dialogue history on world resume.
export const getWorldConversationHistory = query({
  args: {
    worldInstanceId: v.id('worldInstances'),
    limitPerCharacter: v.optional(v.number()),
  },
  handler: async (ctx, { worldInstanceId, limitPerCharacter = 50 }) => {
    const allTurns = await ctx.db
      .query('conversationTurns')
      .withIndex('by_world', (q) => q.eq('worldInstanceId', worldInstanceId))
      .order('asc')
      .collect();

    // Group by characterInstanceId, keeping only the last N per character
    const grouped: Record<string, typeof allTurns> = {};
    for (const turn of allTurns) {
      const key = turn.characterInstanceId as string;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(turn);
    }
    for (const key of Object.keys(grouped)) {
      if (grouped[key].length > limitPerCharacter) {
        grouped[key] = grouped[key].slice(-limitPerCharacter);
      }
    }
    return grouped;
  },
});

// ─── getWorldMemories ─────────────────────────────────────────────────────────
// Returns all characterMemory records for all characters in a world.
// Used to bulk-restore memory on world resume.
export const getWorldMemories = query({
  args: { worldInstanceId: v.id('worldInstances') },
  handler: async (ctx, { worldInstanceId }) => {
    return await ctx.db
      .query('characterMemories')
      .withIndex('by_world', (q) => q.eq('worldInstanceId', worldInstanceId))
      .collect();
  },
});
