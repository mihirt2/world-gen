'use client';

import { Suspense, useCallback, useMemo, useRef, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, Grid } from '@react-three/drei';
import Link from 'next/link';
import { NPCManager } from '@/components/npc/NPCManager';
import { DialogueOverlay } from '@/components/ui/DialogueOverlay';
import { ControlsHUD } from '@/components/ui/ControlsHUD';
import { SceneTitle } from '@/components/ui/SceneTitle';
import { PhysicsWorld, StaticColliders } from '@/components/world/PhysicsWorld';
import { PlayerController } from '@/components/player/PlayerController';
import { NavmeshDebug } from '@/components/world/NavmeshDebug';
import { useNavmesh } from '@/lib/nav/useNavmesh';
import { useCharacterStore } from '@/lib/character/store';
import { buildDialogueContext } from '@/lib/actor/dialogueContext';
import type { DialogueTurn } from '@/lib/character/types';
import { speakTextMock } from '@/lib/voice/azureSpeech';
import { getArchetype } from '@/lib/character/archetypes';

// ─── Scene config ─────────────────────────────────────────────────────────────
const NPC_SPAWNS = [
  {
    instanceId: 'elara_01',
    archetypeId: 'young_supportive_wizard',
    spawnAnchor: 'anchor_npc_01',
    position: [0, 0, -3] as [number, number, number],
    sceneRole: 'companion',
  },
  {
    instanceId: 'aldric_01',
    archetypeId: 'ancient_scholar',
    spawnAnchor: 'anchor_npc_02',
    position: [2.5, 0, -2] as [number, number, number],
    sceneRole: 'quest_giver',
  },
];

const WORLD_FACTS = [
  'You are in a moonlit magical forest clearing.',
  'Strange sounds have been heard in the trees to the north.',
  'The player is searching for a lost artifact.',
];

const SCENE_TAGS = ['forest', 'night', 'tense', 'magical'];

// ─── Main page ────────────────────────────────────────────────────────────────
export default function HomePage() {
  // ─── Navmesh ───────────────────────────────────────────────────────────────
  const { pathfinder } = useNavmesh(true);

  const {
    characters,
    dialogueHistory,
    memory,
    activeInteractionId,
    setActiveInteraction,
    addDialogueTurn,
    applyActorTurn,
    setSpeaking,
    setListening,
    applyVisemeEvent,
    clearBlendshapes,
  } = useCharacterStore();

  const activeId = activeInteractionId;

  // Keyboard: Escape closes dialogue
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveInteraction(null);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setActiveInteraction]);

  const handleInteract = useCallback(
    (instanceId: string) => {
      setActiveInteraction(instanceId);
    },
    [setActiveInteraction]
  );

  const handlePlayerInput = useCallback(
    async (text: string, instanceId: string) => {
      const character = characters[instanceId];
      if (!character) return;

      // 1. Add player turn to history
      const playerTurn: DialogueTurn = { role: 'player', text, timestamp: Date.now() };
      addDialogueTurn(instanceId, playerTurn);
      setListening(instanceId, true);

      try {
        // 2. Build dialogue context
        const ctx = buildDialogueContext(
          character,
          dialogueHistory[instanceId] ?? [],
          memory[instanceId] ?? { instanceId, entries: [], summary: '', lastSummarizedAt: 0 },
          text,
          WORLD_FACTS,
          SCENE_TAGS
        );

        // 3. Call Actor model via API route (keeps API key server-side)
        const response = await fetch('/api/actor-turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ context: ctx }),
        });

        if (!response.ok) throw new Error(`Actor API error: ${response.status}`);
        const { turn } = await response.json();

        // 4. Apply state changes
        setListening(instanceId, false);
        applyActorTurn(instanceId, turn);

        // 5. Add NPC turn to history
        const npcTurn: DialogueTurn = {
          role: 'npc',
          text: turn.spoken_text,
          emotion: turn.emotion,
          timestamp: Date.now(),
        };
        addDialogueTurn(instanceId, npcTurn);

        // 6. Speak via TTS
        setSpeaking(instanceId, true);
        const archetype = getArchetype(character.archetypeId);

        const hasAzureKey = Boolean(process.env.NEXT_PUBLIC_AZURE_SPEECH_KEY);
        if (hasAzureKey) {
          const { speakText } = await import('@/lib/voice/azureSpeech');
          await speakText(turn.spoken_text, {
            voiceName: archetype.voiceProfileId,
            onViseme: (event) => applyVisemeEvent(instanceId, event),
            onComplete: () => {
              setSpeaking(instanceId, false);
              clearBlendshapes(instanceId);
            },
            onError: (err) => {
              console.warn('TTS error:', err);
              setSpeaking(instanceId, false);
            },
          });
        } else {
          // Fallback: browser speech synthesis
          await speakTextMock(turn.spoken_text, {
            onComplete: () => setSpeaking(instanceId, false),
            onError: () => setSpeaking(instanceId, false),
          });
        }
      } catch (err) {
        console.error('Actor turn failed:', err);
        setListening(instanceId, false);
        setSpeaking(instanceId, false);

        // Show error in dialogue history so it's visible
        addDialogueTurn(instanceId, {
          role: 'npc',
          text: '[Error — check console and verify .env.local is set up]',
          timestamp: Date.now(),
        });
      }
    },
    [
      characters,
      dialogueHistory,
      memory,
      addDialogueTurn,
      applyActorTurn,
      applyVisemeEvent,
      clearBlendshapes,
      setListening,
      setSpeaking,
    ]
  );

  return (
    <main className="w-screen h-screen relative">
      {/* 3D Scene */}
      <Canvas
        camera={{ position: [0, 2, 5], fov: 60 }}
        shadows
        className="absolute inset-0"
      >
        <Suspense fallback={null}>
          {/* Atmosphere */}
          <fog attach="fog" args={['#0a0a1a', 15, 35]} />

          {/* Lighting */}
          <ambientLight intensity={0.5} color="#4060a0" />
          <directionalLight
            position={[5, 10, 5]}
            intensity={0.8}
            color="#c0d0ff"
            castShadow
          />
          <pointLight position={[-3, 2, 1]} intensity={1.2} color="#ff9944" distance={8} />
          <pointLight position={[0, 3, -2.5]} intensity={2.5} color="#6080ff" distance={8} />

          {/* Environment */}
          <Environment preset="night" />

          {/* Ground grid */}
          <Grid
            args={[20, 20]}
            cellSize={1}
            cellThickness={0.5}
            cellColor="#303050"
            sectionSize={5}
            sectionThickness={1}
            sectionColor="#404080"
            fadeDistance={20}
            position={[0, 0, 0]}
          />

          {/* Ground plane for shadows */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[30, 30]} />
            <meshStandardMaterial color="#0a0a1a" roughness={1} />
          </mesh>

          {/* Physics layer — wraps colliders and player body */}
          <PhysicsWorld>
            {/* Invisible static colliders (ground + perimeter walls) */}
            <StaticColliders />

            {/* First-person player controller — disabled by default so
                OrbitControls remains active for testing.
                Set enabled={true} to switch to FPS mode. */}
            <PlayerController
              enabled={true}
              spawnPosition={[0, 0.5, 4]}
            />
          </PhysicsWorld>

          {/* NPC System */}
          <NPCManager spawns={NPC_SPAWNS} onInteract={handleInteract} pathfinder={pathfinder} />

          {/* Navmesh debug overlay — set visible={true} to inspect during dev */}
          <NavmeshDebug pathfinder={pathfinder} visible={false} />

          {/* Camera controls */}
          <OrbitControls
            target={[0, 1.2, -2.5]}
            maxPolarAngle={Math.PI / 2.1}
            minDistance={2}
            maxDistance={15}
          />
        </Suspense>
      </Canvas>

      {/* Controls HUD */}
      <ControlsHUD mode="orbit" hideWhenTalking activeConversation={!!activeId} />

      {/* Scene title card */}
      <SceneTitle />

      {/* NPC count indicator */}
      <div className="fixed bottom-4 right-4 text-white/40 text-xs pointer-events-none">
        {Object.keys(characters).length} NPC{Object.keys(characters).length !== 1 ? 's' : ''} in scene
      </div>

      {/* World builder link */}
      <Link
        href="/create"
        className="absolute top-4 right-4 z-10 bg-indigo-600/80 hover:bg-indigo-500
          text-white text-xs px-3 py-1.5 rounded-lg transition-colors"
      >
        Build a World
      </Link>

      {/* Status indicator */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 pointer-events-none">
        <div className="bg-black/60 text-white/60 text-xs px-3 py-1 rounded-full">
          {process.env.NEXT_PUBLIC_AZURE_SPEECH_KEY
            ? '🔊 Azure TTS active'
            : '🔇 Browser TTS (set NEXT_PUBLIC_AZURE_SPEECH_KEY for Azure)'}
        </div>
      </div>

      {/* Dialogue UI */}
      <DialogueOverlay onPlayerInput={handlePlayerInput} />
    </main>
  );
}
