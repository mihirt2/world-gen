import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  worldTemplates: defineTable({
    name: v.string(),
    displayName: v.string(),
    description: v.string(),
    defaultAtmosphere: v.any(),
    availableModules: v.array(v.string()),
    thumbnailUrl: v.optional(v.string()),
    createdAt: v.number(),
  }),

  worldInstances: defineTable({
    templateId: v.optional(v.id('worldTemplates')),
    ownerId: v.string(),
    name: v.string(),
    sceneSpecJson: v.string(),
    manifestJson: v.string(),
    status: v.union(
      v.literal('draft'),
      v.literal('active'),
      v.literal('archived')
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
    lastPlayedAt: v.optional(v.number()),
  }).index('by_owner', ['ownerId', 'updatedAt']),

  playerStates: defineTable({
    worldInstanceId: v.id('worldInstances'),
    sessionId: v.string(),
    position: v.array(v.number()),
    rotation: v.number(),
    updatedAt: v.number(),
  }).index('by_world_session', ['worldInstanceId', 'sessionId']),

  characterInstances: defineTable({
    worldInstanceId: v.id('worldInstances'),
    archetypeId: v.string(),
    instanceId: v.string(),
    spawnAnchor: v.string(),
    position: v.array(v.number()),
    trust: v.number(),
    tension: v.number(),
    mood: v.string(),
    sceneRole: v.string(),
    updatedAt: v.number(),
  }).index('by_world', ['worldInstanceId'])
    .index('by_world_instance', ['worldInstanceId', 'instanceId']),

  characterMemories: defineTable({
    characterInstanceId: v.id('characterInstances'),
    worldInstanceId: v.id('worldInstances'),
    entries: v.array(v.string()),
    summary: v.string(),
    lastSummarizedAt: v.number(),
    updatedAt: v.number(),
  }).index('by_character', ['characterInstanceId'])
    .index('by_world', ['worldInstanceId']),

  conversationTurns: defineTable({
    worldInstanceId: v.id('worldInstances'),
    characterInstanceId: v.id('characterInstances'),
    sessionId: v.string(),
    role: v.union(v.literal('player'), v.literal('npc')),
    text: v.string(),
    emotion: v.optional(v.string()),
    timestamp: v.number(),
  }).index('by_character', ['characterInstanceId', 'timestamp'])
    .index('by_world', ['worldInstanceId', 'timestamp']),

  worldEvents: defineTable({
    worldInstanceId: v.id('worldInstances'),
    sessionId: v.string(),
    eventType: v.string(),
    payload: v.string(),
    timestamp: v.number(),
  }).index('by_world', ['worldInstanceId', 'timestamp']),
});
