"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { CompiledSceneManifest, ResolvedModule, Vector3 } from "@world-gen/scene-schema";

type LegacyCompatibleManifest = Omit<
  CompiledSceneManifest,
  "render_plan" | "runtime_surfaces" | "trace"
> & {
  render_plan?: CompiledSceneManifest["render_plan"];
  runtime_surfaces?: CompiledSceneManifest["runtime_surfaces"];
  trace?: CompiledSceneManifest["trace"];
};

type ScenePreviewProps = {
  manifest: LegacyCompatibleManifest;
};

export function ScenePreview({ manifest }: ScenePreviewProps) {
  const renderNodeCount = manifest.render_plan?.nodes.length ?? 0;
  const walkableCount = manifest.runtime_surfaces?.walkable_footprints.length ?? 0;
  const socketCount = manifest.runtime_surfaces?.sockets.length ?? 0;
  const trace = manifest.trace;

  return (
    <div className="scene-frame">
      <div className="scene-labelbar">
        <div>
          <p className="panel-label">Viewport</p>
          <strong>{manifest.atmosphere.skybox}</strong>
        </div>
        <div className="scene-meta">
          <span>{manifest.modules.length} modules</span>
          <span>{manifest.props.length} props</span>
          <span>{manifest.connections.length} links</span>
          {manifest.render_plan ? <span>{renderNodeCount} render nodes</span> : null}
          {manifest.runtime_surfaces ? <span>{walkableCount} walkable zones</span> : null}
          {manifest.runtime_surfaces ? <span>{socketCount} sockets</span> : null}
        </div>
      </div>
      {(manifest.render_plan || manifest.trace) && (
        <div className="scene-labelbar" style={{ marginTop: "0.5rem" }}>
          <div className="scene-meta">
            {manifest.render_plan ? (
              <>
                <span>Palette {manifest.render_plan.theme.palette_id}</span>
                <span>Lighting {manifest.render_plan.theme.lighting_preset_id}</span>
                <span>Ground {manifest.render_plan.theme.ground_preset_id}</span>
              </>
            ) : null}
            {trace ? (
              <>
                <span>Trace {trace.termination_reason}</span>
                <span>Request {trace.request_id}</span>
              </>
            ) : null}
          </div>
        </div>
      )}

      <div className="scene-canvas">
        <Canvas camera={{ position: [16, 11, 22], fov: 42 }} dpr={[1, 1.5]}>
          <color attach="background" args={["#0b1120"]} />
          <fog attach="fog" args={["#0b1120", 16, 55]} />
          <ambientLight intensity={0.75} color="#b8d6ff" />
          <directionalLight position={[12, 18, 8]} intensity={1.7} color="#d9ecff" />
          <directionalLight position={[-10, 6, -14]} intensity={0.55} color="#88c7ff" />
          <gridHelper args={[70, 70, "#28406c", "#16233f"]} position={[0, -2.75, 0]} />
          <OrbitControls enableDamping />
          {manifest.modules.map((module) => (
            <ModuleVolume key={module.instance_id} module={module} />
          ))}
          {manifest.connections.map((connection) => (
            <ConnectionMarker
              key={`${connection.from.module_instance_id}.${connection.from.connector_id}-${connection.to.module_instance_id}.${connection.to.connector_id}`}
              from={connection.from.world_position}
              to={connection.to.world_position}
            />
          ))}
          {manifest.props.map((prop) => (
            <ScenePropMarker
              key={prop.anchor_ref}
              position={prop.world_position}
              size={prop.size}
              color={prop.color}
            />
          ))}
        </Canvas>
      </div>
    </div>
  );
}

type ModuleVolumeProps = {
  module: ResolvedModule;
};

function ModuleVolume({ module }: ModuleVolumeProps) {
  return (
    <>
      <group
        position={module.transform.position}
        rotation={module.transform.rotation}
        scale={module.transform.scale}
      >
        <mesh castShadow receiveShadow>
          <boxGeometry args={module.size} />
          <meshStandardMaterial color={module.color} metalness={0.12} roughness={0.72} />
        </mesh>
      </group>

      {module.connectors.map((connector) => (
        <mesh key={`${module.instance_id}-${connector.id}`} position={connector.world_position} castShadow receiveShadow>
          <sphereGeometry args={[0.26, 18, 18]} />
          <meshStandardMaterial color="#f7d37d" emissive="#f7d37d" emissiveIntensity={0.55} />
        </mesh>
      ))}

      {module.anchors.map((anchor) => (
        <mesh key={`${module.instance_id}-${anchor.id}`} position={anchor.world_position}>
          <sphereGeometry args={[0.16, 16, 16]} />
          <meshStandardMaterial color="#9af7b6" emissive="#9af7b6" emissiveIntensity={0.45} />
        </mesh>
      ))}
    </>
  );
}

type ScenePropMarkerProps = {
  position: Vector3;
  size: Vector3;
  color: string;
};

function ScenePropMarker({ position, size, color }: ScenePropMarkerProps) {
  return (
    <group position={position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.45} />
      </mesh>
      <mesh position={[0, size[1] * 0.65, 0]}>
        <sphereGeometry args={[0.08, 12, 12]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

type ConnectionMarkerProps = {
  from: Vector3;
  to: Vector3;
};

function ConnectionMarker({ from, to }: ConnectionMarkerProps) {
  const midpoint: Vector3 = [
    (from[0] + to[0]) / 2,
    (from[1] + to[1]) / 2 + 0.15,
    (from[2] + to[2]) / 2,
  ];
  const size: Vector3 = [
    Math.max(Math.abs(from[0] - to[0]), 0.2),
    0.08,
    Math.max(Math.abs(from[2] - to[2]), 0.2),
  ];

  return (
    <mesh position={midpoint}>
      <boxGeometry args={size} />
      <meshStandardMaterial color="#87d7ff" emissive="#87d7ff" emissiveIntensity={0.35} />
    </mesh>
  );
}
