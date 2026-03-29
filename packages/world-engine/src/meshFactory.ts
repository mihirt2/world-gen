import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import type { ModuleTemplateId, PropTemplateId, Vector3 } from "@world-gen/scene-schema";

type PrimitiveParams = Record<string, string | number | boolean>;
function numericParam(params: PrimitiveParams, key: string, fallback: number): number {
  const value = params[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
type MaterialConfig = ConstructorParameters<typeof MeshStandardMaterial>[0];

function makeMaterial(color: string, overrides: Partial<MaterialConfig> = {}) {
  return new MeshStandardMaterial({
    color,
    roughness: 0.85,
    metalness: 0.15,
    ...overrides,
  });
}

function addGeometry(
  group: Group,
  geometry: BufferGeometry,
  color: string,
  position: Vector3 = [0, 0, 0],
  rotation: Vector3 = [0, 0, 0],
  scale: Vector3 = [1, 1, 1],
  overrides: Partial<MaterialConfig> = {},
): Mesh {
  const mesh = new Mesh(geometry, makeMaterial(color, overrides));
  mesh.position.set(position[0], position[1], position[2]);
  mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addBox(
  group: Group,
  width: number,
  height: number,
  depth: number,
  color: string,
  position: Vector3,
  rotation: Vector3 = [0, 0, 0],
): Mesh {
  return addGeometry(group, new BoxGeometry(width, height, depth), color, position, rotation);
}

function addRoundedBox(
  group: Group,
  width: number,
  height: number,
  depth: number,
  color: string,
  position: Vector3,
  rotation: Vector3 = [0, 0, 0],
  radius = Math.max(0.04, Math.min(width, height, depth) * 0.08),
): Mesh {
  return addGeometry(
    group,
    new RoundedBoxGeometry(width, height, depth, 4, radius),
    color,
    position,
    rotation,
  );
}

function addCylinder(
  group: Group,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  color: string,
  position: Vector3,
  rotation: Vector3 = [0, 0, 0],
  radialSegments = 16,
): Mesh {
  return addGeometry(
    group,
    new CylinderGeometry(radiusTop, radiusBottom, height, radialSegments),
    color,
    position,
    rotation,
  );
}

function addCone(
  group: Group,
  radius: number,
  height: number,
  color: string,
  position: Vector3,
  rotation: Vector3 = [0, 0, 0],
): Mesh {
  return addGeometry(group, new ConeGeometry(radius, height, 16), color, position, rotation);
}

function addSphere(
  group: Group,
  radius: number,
  color: string,
  position: Vector3,
  rotation: Vector3 = [0, 0, 0],
  overrides: Partial<MaterialConfig> = {},
): Mesh {
  return addGeometry(
    group,
    new SphereGeometry(radius, 18, 14),
    color,
    position,
    rotation,
    [1, 1, 1],
    overrides,
  );
}

function addHalfSphereBowl(
  group: Group,
  radius: number,
  color: string,
  position: Vector3,
  rotation: Vector3 = [0, 0, 0],
): Mesh {
  return addGeometry(
    group,
    new SphereGeometry(radius, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    color,
    position,
    rotation,
  );
}

function addTorus(
  group: Group,
  radius: number,
  tube: number,
  color: string,
  position: Vector3,
  rotation: Vector3 = [0, 0, 0],
): Mesh {
  return addGeometry(group, new TorusGeometry(radius, tube, 10, 24), color, position, rotation);
}

function addRingDisc(
  group: Group,
  innerRadius: number,
  outerRadius: number,
  color: string,
  position: Vector3,
): Mesh {
  return addGeometry(
    group,
    new RingGeometry(innerRadius, outerRadius, 24),
    color,
    position,
    [-Math.PI / 2, 0, 0],
  );
}

function addOctaCrystal(
  group: Group,
  radius: number,
  color: string,
  position: Vector3,
  overrides: Partial<MaterialConfig> = {},
): Mesh {
  return addGeometry(
    group,
    new OctahedronGeometry(radius, 0),
    color,
    position,
    [0, Math.PI / 4, 0],
    [1, 1.4, 1],
    overrides,
  );
}

function assertNever(value: never): never {
  throw new Error(`Unhandled template id: ${String(value)}`);
}

export function buildModuleTemplateGroup(
  templateId: ModuleTemplateId,
  size: Vector3,
  _params: PrimitiveParams = {},
  color = "#888888",
): Group {
  const [w, h, d] = size;
  const group = new Group();

  switch (templateId) {
    case "path_segment": {
      addBox(group, w, 0.3, d, color, [0, 0.15, 0]);
      addBox(group, Math.max(2.2, w * 0.22), 0.04, d * 0.92, "#7a6448", [0, 0.32, 0]);
      addBox(group, 0.18, 0.22, d * 0.92, "#4c463e", [w * 0.18, 0.11, 0]);
      addBox(group, 0.18, 0.22, d * 0.92, "#4c463e", [-w * 0.18, 0.11, 0]);
      return group;
    }

    case "clearing": {
      addCylinder(group, Math.min(w, d) * 0.48, Math.min(w, d) * 0.48, 0.28, color, [0, 0.14, 0]);
      addCylinder(group, Math.min(w, d) * 0.2, Math.min(w, d) * 0.2, 0.04, "#6b5c46", [0, 0.31, 0]);
      return group;
    }

    case "vista_platform": {
      addBox(group, w * 0.78, 0.35, d * 0.62, color, [0, 1.25, 0]);
      const px = w * 0.28;
      const pz = d * 0.2;
      for (const x of [-px, px] as const) {
        for (const z of [-pz, pz] as const) {
          addBox(group, 0.35, 1.25, 0.35, "#4d4032", [x, 0.625, z]);
        }
      }
      addBox(group, w * 0.82, 0.12, 0.22, "#6f6559", [0, 1.48, d * 0.31]);
      return group;
    }

    case "courtyard": {
      addBox(group, w, 0.35, d, color, [0, 0.175, 0]);
      addBox(group, w, 0.55, 0.35, "#6d6254", [0, 0.275, d * 0.5 - 0.175]);
      addBox(group, w, 0.55, 0.35, "#6d6254", [0, 0.275, -d * 0.5 + 0.175]);
      addBox(group, 0.35, 0.55, d, "#6d6254", [w * 0.5 - 0.175, 0.275, 0]);
      addBox(group, 0.35, 0.55, d, "#6d6254", [-w * 0.5 + 0.175, 0.275, 0]);
      return group;
    }

    case "corridor": {
      addBox(group, w, 0.28, d, color, [0, 0.14, 0]);
      addBox(group, 0.32, h * 0.8, d, "#5c554d", [w * 0.5 - 0.16, h * 0.4, 0]);
      addBox(group, 0.32, h * 0.8, d, "#5c554d", [-w * 0.5 + 0.16, h * 0.4, 0]);
      addBox(group, w * 0.9, 0.18, 0.28, "#857867", [0, h * 0.72, 0]);
      addBox(group, w * 0.9, 0.18, 0.28, "#857867", [0, h * 0.72, d * 0.3]);
      addBox(group, w * 0.9, 0.18, 0.28, "#857867", [0, h * 0.72, -d * 0.3]);
      return group;
    }

    case "tower": {
      const r = Math.min(w, d) * 0.48;
      addCylinder(group, r, r, h * 0.78, color, [0, h * 0.39, 0], [0, 0, 0], 20);
      addCylinder(group, r * 1.04, r * 1.04, 0.22, "#6a6258", [0, h * 0.79, 0], [0, 0, 0], 20);
      for (let i = 0; i < 8; i += 1) {
        const theta = (i / 8) * Math.PI * 2;
        addBox(
          group,
          0.35,
          0.45,
          0.35,
          "#7a7268",
          [Math.cos(theta) * r * 0.82, h * 0.96, Math.sin(theta) * r * 0.82],
        );
      }
      return group;
    }

    case "library": {
      addBox(group, w, 0.3, d, color, [0, 0.15, 0]);
      addBox(group, w, h * 0.7, 0.25, "#5a4a3d", [0, h * 0.35, -d * 0.5 + 0.125]);
      addBox(group, 0.25, h * 0.7, d, "#5a4a3d", [w * 0.5 - 0.125, h * 0.35, 0]);
      addBox(group, 0.25, h * 0.7, d, "#5a4a3d", [-w * 0.5 + 0.125, h * 0.35, 0]);
      addBox(group, 0.7, h * 0.52, 0.55, "#7a5d3e", [-w * 0.3, h * 0.26, -d * 0.28]);
      addBox(group, 0.7, h * 0.52, 0.55, "#7a5d3e", [0, h * 0.26, -d * 0.28]);
      addBox(group, 0.7, h * 0.52, 0.55, "#7a5d3e", [w * 0.3, h * 0.26, -d * 0.28]);
      return group;
    }

    case "plaza": {
      addBox(group, w, 0.28, d, color, [0, 0.14, 0]);
      addBox(group, w * 0.88, 0.04, d * 0.88, "#3e3e50", [0, 0.31, 0]);
      addBox(group, w, 0.14, 0.24, "#58586a", [0, 0.07, d * 0.5 - 0.12]);
      addBox(group, w, 0.14, 0.24, "#58586a", [0, 0.07, -d * 0.5 + 0.12]);
      return group;
    }

    case "alley": {
      addBox(group, w, 0.24, d, color, [0, 0.12, 0]);
      addBox(group, 0.28, h * 0.75, d, "#262634", [w * 0.5 - 0.14, h * 0.375, 0]);
      addBox(group, 0.24, h * 0.55, d, "#1d1d29", [-w * 0.5 + 0.12, h * 0.275, 0]);
      addBox(group, w * 0.5, 0.12, 0.2, "#3b3b4a", [0, h * 0.65, d * 0.2]);
      return group;
    }

    case "rooftop": {
      addBox(group, w, 0.26, d, color, [0, 0.13, 0]);
      addBox(group, w, 0.45, 0.2, "#505060", [0, 0.225, d * 0.5 - 0.1]);
      addBox(group, w, 0.45, 0.2, "#505060", [0, 0.225, -d * 0.5 + 0.1]);
      addBox(group, 0.2, 0.45, d, "#505060", [w * 0.5 - 0.1, 0.225, 0]);
      addBox(group, 0.2, 0.45, d, "#505060", [-w * 0.5 + 0.1, 0.225, 0]);
      addRoundedBox(group, w * 0.18, 0.5, d * 0.14, "#3d4552", [0, 0.38, 0]);
      return group;
    }

    case "garden": {
      addBox(group, w, 0.24, d, color, [0, 0.12, 0]);
      addBox(group, w * 0.18, 0.3, d * 0.18, "#49623d", [-w * 0.28, 0.15, -d * 0.28]);
      addBox(group, w * 0.18, 0.3, d * 0.18, "#49623d", [w * 0.28, 0.15, -d * 0.28]);
      addBox(group, w * 0.18, 0.3, d * 0.18, "#49623d", [-w * 0.28, 0.15, d * 0.28]);
      addBox(group, w * 0.18, 0.3, d * 0.18, "#49623d", [w * 0.28, 0.15, d * 0.28]);
      return group;
    }

    case "market": {
      addBox(group, w, 0.26, d, color, [0, 0.13, 0]);
      addBox(group, 0.18, 2.1, 0.18, "#5d4a3b", [-w * 0.24, 1.05, -d * 0.18]);
      addBox(group, 0.18, 2.1, 0.18, "#5d4a3b", [w * 0.24, 1.05, -d * 0.18]);
      addBox(group, 0.18, 2.1, 0.18, "#5d4a3b", [-w * 0.24, 1.05, d * 0.18]);
      addBox(group, 0.18, 2.1, 0.18, "#5d4a3b", [w * 0.24, 1.05, d * 0.18]);
      addBox(group, w * 0.58, 0.16, d * 0.46, "#8d2f5a", [0, 2.02, 0]);
      return group;
    }

    case "subway": {
      addBox(group, w, 0.22, d, color, [0, 0.11, 0]);
      addBox(group, w * 0.28, 0.06, d * 0.96, "#5f5f70", [-w * 0.32, 0.25, 0]);
      addBox(group, w * 0.28, 0.06, d * 0.96, "#5f5f70", [w * 0.32, 0.25, 0]);
      addCylinder(group, 0.05, 0.05, d * 0.94, "#8d7f63", [-w * 0.08, 0.08, 0], [Math.PI / 2, 0, 0], 10);
      addCylinder(group, 0.05, 0.05, d * 0.94, "#8d7f63", [w * 0.08, 0.08, 0], [Math.PI / 2, 0, 0], 10);
      return group;
    }

    case "ruins": {
      addBox(group, w, 0.28, d, color, [0, 0.14, 0]);
      addBox(group, w * 0.36, h * 0.36, 0.28, "#746f64", [-w * 0.22, h * 0.18, -d * 0.32]);
      addBox(group, w * 0.18, h * 0.5, 0.28, "#6b665e", [w * 0.16, h * 0.25, -d * 0.26]);
      addBox(group, 0.3, h * 0.42, d * 0.26, "#7b7364", [-w * 0.32, h * 0.21, d * 0.16]);
      return group;
    }

    case "hollow": {
      addCylinder(group, Math.min(w, d) * 0.48, Math.min(w, d) * 0.48, 0.22, color, [0, 0.11, 0]);
      addTorus(group, Math.min(w, d) * 0.24, 0.26, "#5d4735", [0, 0.18, 0], [-Math.PI / 2, 0, 0]);
      addCylinder(group, 0.18, 0.22, 1.1, "#5a4736", [w * 0.18, 0.55, d * 0.12], [0.2, 0.4, 0], 10);
      addCylinder(group, 0.18, 0.22, 1.2, "#5a4736", [-w * 0.16, 0.6, d * 0.08], [-0.25, -0.35, 0], 10);
      return group;
    }

    case "vault_room": {
      addBox(group, w, 0.3, d, color, [0, 0.15, 0]);
      addBox(group, w, h * 0.55, 0.28, "#5e584f", [0, h * 0.275, -d * 0.5 + 0.14]);
      addBox(group, 0.28, h * 0.55, d, "#5e584f", [w * 0.5 - 0.14, h * 0.275, 0]);
      addBox(group, 0.28, h * 0.55, d, "#5e584f", [-w * 0.5 + 0.14, h * 0.275, 0]);
      addRoundedBox(group, 1.6, 1.0, 1.6, "#847765", [0, 0.5, 0]);
      return group;
    }

    case "lounge": {
      addBox(group, w, 0.24, d, color, [0, 0.12, 0]);
      addRoundedBox(group, w * 0.28, 1.0, 0.8, "#291c36", [0, 0.5, -d * 0.28]);
      addRoundedBox(group, w * 0.22, 0.6, 0.9, "#4b174d", [-w * 0.22, 0.3, d * 0.18]);
      addRoundedBox(group, w * 0.22, 0.6, 0.9, "#4b174d", [w * 0.22, 0.3, d * 0.18]);
      return group;
    }

    case "observatory": {
      const r = Math.min(w, d) * 0.48;
      addCylinder(group, r, r, 0.3, color, [0, 0.15, 0], [0, 0, 0], 24);
      addRingDisc(group, r * 0.62, r * 0.82, "#5f6c86", [0, 0.31, 0]);
      addCylinder(group, 0.7, 0.9, 0.8, "#55607c", [0, 0.4, 0], [0, 0, 0], 16);
      addCylinder(group, 0.12, 0.12, 2.0, "#3a445f", [0.9, 1.1, -0.9], [0.6, 0, 0.7], 10);
      return group;
    }

    case "stairs": {
      const steps = 6;
      const stepH = Math.max(0.18, h / (steps + 2));
      const stepD = d / steps;
      for (let i = 0; i < steps; i += 1) {
        addBox(
          group,
          w,
          stepH,
          stepD,
          color,
          [0, stepH * (i + 0.5), -d * 0.5 + stepD * (i + 0.5)],
        );
      }
      return group;
    }

    case "archway": {
      addBox(group, 0.6, h * 0.9, 0.6, color, [-w * 0.28, h * 0.45, 0]);
      addBox(group, 0.6, h * 0.9, 0.6, color, [w * 0.28, h * 0.45, 0]);
      addBox(group, w * 0.72, 0.5, 0.7, color, [0, h * 0.82, 0]);
      return group;
    }

    case "bridge": {
      addBox(group, w, 0.22, d * 0.6, color, [0, 0.11, 0]);
      addBox(group, 0.15, 0.8, 0.15, "#5f4d3d", [-w * 0.45, 0.4, -d * 0.24]);
      addBox(group, 0.15, 0.8, 0.15, "#5f4d3d", [w * 0.45, 0.4, -d * 0.24]);
      addBox(group, 0.15, 0.8, 0.15, "#5f4d3d", [-w * 0.45, 0.4, d * 0.24]);
      addBox(group, 0.15, 0.8, 0.15, "#5f4d3d", [w * 0.45, 0.4, d * 0.24]);
      addBox(group, w, 0.08, 0.08, "#705944", [0, 0.78, -d * 0.24]);
      addBox(group, w, 0.08, 0.08, "#705944", [0, 0.78, d * 0.24]);
      return group;
    }

    case "platform_round": {
      addCylinder(group, Math.min(w, d) * 0.48, Math.min(w, d) * 0.48, 0.28, color, [0, 0.14, 0], [0, 0, 0], 24);
      return group;
    }

    case "room": {
      addBox(group, w, 0.26, d, color, [0, 0.13, 0]);
      addBox(group, w, h * 0.62, 0.22, "#666057", [0, h * 0.31, -d * 0.5 + 0.11]);
      addBox(group, w, h * 0.62, 0.22, "#666057", [0, h * 0.31, d * 0.5 - 0.11]);
      addBox(group, 0.22, h * 0.62, d, "#666057", [w * 0.5 - 0.11, h * 0.31, 0]);
      addBox(group, 0.22, h * 0.62, d, "#666057", [-w * 0.5 + 0.11, h * 0.31, 0]);
      return group;
    }

    case "chamber": {
      addBox(group, w, 0.28, d, color, [0, 0.14, 0]);
      addCylinder(group, 0.35, 0.42, h * 0.7, "#756b60", [w * 0.34, h * 0.35, d * 0.34], [0, 0, 0], 14);
      addCylinder(group, 0.35, 0.42, h * 0.7, "#756b60", [-w * 0.34, h * 0.35, d * 0.34], [0, 0, 0], 14);
      addCylinder(group, 0.35, 0.42, h * 0.7, "#756b60", [w * 0.34, h * 0.35, -d * 0.34], [0, 0, 0], 14);
      addCylinder(group, 0.35, 0.42, h * 0.7, "#756b60", [-w * 0.34, h * 0.35, -d * 0.34], [0, 0, 0], 14);
      return group;
    }

    default:
      return assertNever(templateId);
  }
}

export function buildPropTemplateGroup(
  templateId: PropTemplateId,
  size: Vector3,
  params: PrimitiveParams = {},
  color = "#888888",
): Group {
  const [w, h, d] = size;
  const group = new Group();

  switch (templateId) {
    case "lantern": {
      addTorus(group, Math.max(0.14, w * 0.22), 0.04, "#3a3128", [0, 0, 0], [Math.PI / 2, 0, 0]);
      addRoundedBox(group, w * 0.7, h * 0.7, d * 0.7, "#2e2a26", [0, -h * 0.42, 0]);
      addSphere(group, Math.max(0.14, w * 0.18), color, [0, -h * 0.42, 0], [0, 0, 0], {
        emissive: color,
        emissiveIntensity: 1.2,
      });
      return group;
    }

    case "torch": {
      addCylinder(group, 0.05, 0.07, h * 0.8, "#5a3d25", [0, -h * 0.4, 0], [0, 0, 0], 10);
      addCone(group, Math.max(0.08, w * 0.2), h * 0.26, color, [0, -h * 0.78, 0], [0, 0, 0]);
      addSphere(group, Math.max(0.07, w * 0.14), "#ffb45e", [0, -h * 0.73, 0], [0, 0, 0], {
        emissive: "#ff8a33",
        emissiveIntensity: 1.6,
      });
      return group;
    }

    case "stool": {
      addCylinder(group, w * 0.34, w * 0.38, 0.12, color, [0, 0.94, 0], [0, 0, 0], 14);
      for (const x of [-w * 0.22, w * 0.22] as const) {
        for (const z of [-d * 0.22, d * 0.22] as const) {
          addCylinder(group, 0.05, 0.05, 0.9, "#5d4028", [x, 0.45, z], [0, 0, 0], 8);
        }
      }
      return group;
    }

    case "statue": {
      addRoundedBox(group, w * 0.7, 0.35, d * 0.7, "#746c63", [0, 0.175, 0]);
      addGeometry(group, new CapsuleGeometry(w * 0.18, h * 0.45, 4, 10), "#9b9488", [0, 0.78, 0]);
      addSphere(group, w * 0.16, "#a59d92", [0, 1.3, 0]);
      return group;
    }

    case "sign": {
      addBox(group, 0.08, h * 0.5, 0.08, "#3a3a3a", [0, -h * 0.25, 0]);
      addRoundedBox(group, w, h * 0.42, d, color, [0, -h * 0.6, 0.02]);
      return group;
    }

    case "holoboard": {
      addCylinder(group, 0.05, 0.06, h * 0.55, "#454545", [0, h * 0.275, 0], [0, 0, 0], 10);
      addRoundedBox(group, w, h * 0.45, d, color, [0, h * 0.72, 0], [0, 0, 0]);
      addRoundedBox(group, w * 0.92, h * 0.38, Math.max(0.04, d * 0.3), "#6fe9ff", [0, h * 0.72, d * 0.02], [0, 0, 0]);
      return group;
    }

    case "obelisk": {
      addBox(group, w * 0.7, 0.2, d * 0.7, "#66615b", [0, 0.1, 0]);
      addCylinder(group, w * 0.24, w * 0.34, h * 0.8, color, [0, 0.2 + h * 0.4, 0], [0, 0, 0], 8);
      return group;
    }

    case "mushroom": {
      addCylinder(group, w * 0.16, w * 0.2, h * 0.45, "#d9d1c7", [0, h * 0.225, 0], [0, 0, 0], 10);
      addSphere(group, w * 0.4, color, [0, h * 0.6, 0], [0, 0, 0], {});
      group.children[group.children.length - 1]!.scale.set(1.15, 0.6, 1.15);
      return group;
    }

    case "tome": {
      addRoundedBox(group, w, 0.12, d, "#5d2f2a", [0, 0.18, 0]);
      addRoundedBox(group, w * 0.86, 0.08, d * 0.82, "#d8cba8", [0, 0.24, 0]);
      addRoundedBox(group, w, 0.12, d, color, [0, 0.3, 0]);
      return group;
    }

    case "crystal": {
      addOctaCrystal(group, Math.max(w, d) * 0.26, color, [0, h * 0.42, 0], {
        emissive: color,
        emissiveIntensity: 0.8,
      });
      addCylinder(group, 0.1, 0.14, 0.18, "#464646", [0, 0.09, 0], [0, 0, 0], 10);
      return group;
    }

    case "fountain": {
      addCylinder(group, w * 0.45, w * 0.5, 0.3, "#8b8b87", [0, 0.15, 0], [0, 0, 0], 18);
      addCylinder(group, w * 0.16, w * 0.2, h * 0.45, "#9c9c95", [0, h * 0.225 + 0.15, 0], [0, 0, 0], 14);
      addCylinder(group, w * 0.32, w * 0.36, 0.08, "#5bb8d7", [0, 0.31, 0], [0, 0, 0], 18);
      return group;
    }

    case "vendor_stall": {
      addBox(group, w * 0.9, h * 0.4, d * 0.7, "#7a5633", [0, h * 0.2, 0]);
      addBox(group, 0.08, h * 0.65, 0.08, "#5d4028", [-w * 0.32, h * 0.72, -d * 0.22]);
      addBox(group, 0.08, h * 0.65, 0.08, "#5d4028", [w * 0.32, h * 0.72, -d * 0.22]);
      addBox(group, 0.08, h * 0.65, 0.08, "#5d4028", [-w * 0.32, h * 0.72, d * 0.22]);
      addBox(group, 0.08, h * 0.65, 0.08, "#5d4028", [w * 0.32, h * 0.72, d * 0.22]);
      addBox(group, w, 0.1, d * 0.85, color, [0, h * 1.02, 0]);
      return group;
    }

    case "crystal_orb": {
      addSphere(group, w * 0.32, color, [0, h * 0.6, 0], [0, 0, 0], {
        emissive: color,
        emissiveIntensity: 0.9,
      });
      addTorus(group, w * 0.22, 0.04, "#5a4a6f", [0, h * 0.28, 0], [Math.PI / 2, 0, 0]);
      addCylinder(group, 0.1, 0.14, h * 0.28, "#5a4a6f", [0, h * 0.14, 0], [0, 0, 0], 10);
      return group;
    }

    case "barrel": {
      addCylinder(group, w * 0.34, w * 0.28, h * 0.9, "#7b5637", [0, h * 0.45, 0], [0, 0, 0], 18);
      addTorus(group, w * 0.26, 0.03, "#353535", [0, h * 0.18, 0], [Math.PI / 2, 0, 0]);
      addTorus(group, w * 0.28, 0.03, "#353535", [0, h * 0.45, 0], [Math.PI / 2, 0, 0]);
      addTorus(group, w * 0.26, 0.03, "#353535", [0, h * 0.72, 0], [Math.PI / 2, 0, 0]);
      return group;
    }

    case "bench": {
      addBox(group, w, 0.12, d * 0.42, color, [0, 0.6, 0]);
      addBox(group, w, 0.12, d * 0.18, color, [0, 1.0, -d * 0.12]);
      for (const x of [-w * 0.34, w * 0.34] as const) {
        addBox(group, 0.1, 0.58, 0.1, "#5c412a", [x, 0.29, d * 0.12]);
        addBox(group, 0.1, 0.58, 0.1, "#5c412a", [x, 0.29, -d * 0.12]);
      }
      return group;
    }

    case "crate": {
      addRoundedBox(group, w, h, d, "#7d5d3d", [0, h * 0.5, 0], [0, 0, 0], 0.04);
      addBox(group, w * 0.9, 0.06, 0.06, "#4e3b28", [0, h * 0.72, d * 0.47]);
      addBox(group, w * 0.9, 0.06, 0.06, "#4e3b28", [0, h * 0.72, -d * 0.47]);
      addBox(group, 0.06, h * 0.8, 0.06, "#4e3b28", [w * 0.47, h * 0.5, 0]);
      addBox(group, 0.06, h * 0.8, 0.06, "#4e3b28", [-w * 0.47, h * 0.5, 0]);
      return group;
    }

    case "chest": {
      addRoundedBox(group, w, h * 0.5, d, "#77562f", [0, h * 0.25, 0]);
      addRoundedBox(group, w * 0.96, h * 0.34, d * 0.96, color, [0, h * 0.58, 0], [0, 0, 0], 0.08);
      addBox(group, 0.12, 0.14, 0.04, "#c5a13c", [0, h * 0.4, d * 0.5 + 0.01]);
      return group;
    }

    case "pillar": {
      addCylinder(group, w * 0.4, w * 0.45, 0.18, "#7f7b74", [0, 0.09, 0], [0, 0, 0], 16);
      addCylinder(group, w * 0.24, w * 0.28, h * 0.72, color, [0, h * 0.36 + 0.18, 0], [0, 0, 0], 16);
      addCylinder(group, w * 0.34, w * 0.4, 0.16, "#8a857c", [0, h * 0.78 + 0.18, 0], [0, 0, 0], 16);
      return group;
    }

    case "brazier": {
      addCylinder(group, 0.08, 0.1, h * 0.38, "#393939", [0, h * 0.19, 0], [0, 0, 0], 10);
      addHalfSphereBowl(group, w * 0.32, "#4a4a4a", [0, h * 0.44, 0], [Math.PI, 0, 0]);
      addCone(group, w * 0.16, h * 0.24, "#ff7d32", [0, h * 0.55, 0], [0, 0, 0]);
      addSphere(group, w * 0.12, "#ffbe6b", [0, h * 0.5, 0], [0, 0, 0], {
        emissive: "#ff8c3a",
        emissiveIntensity: 1.6,
      });
      return group;
    }

    case "rack": {
      for (const x of [-w * 0.35, w * 0.35] as const) {
        addBox(group, 0.08, h, 0.08, "#5b452d", [x, h * 0.5, -d * 0.2]);
        addBox(group, 0.08, h, 0.08, "#5b452d", [x, h * 0.5, d * 0.2]);
      }
      addBox(group, w * 0.8, 0.08, d * 0.5, color, [0, h * 0.25, 0]);
      addBox(group, w * 0.8, 0.08, d * 0.5, color, [0, h * 0.52, 0]);
      addBox(group, w * 0.8, 0.08, d * 0.5, color, [0, h * 0.79, 0]);
      return group;
    }

    case "campfire": {
      addCylinder(group, 0.07, 0.07, w * 0.9, "#6a492b", [0, 0.1, 0], [0, 0, Math.PI / 4], 10);
      addCylinder(group, 0.07, 0.07, w * 0.9, "#6a492b", [0, 0.1, 0], [0, 0, -Math.PI / 4], 10);
      addCylinder(group, 0.07, 0.07, w * 0.9, "#6a492b", [0, 0.1, 0], [Math.PI / 5, 0, 0], 10);
      addCone(group, w * 0.18, h * 0.45, "#ff7f2a", [0, h * 0.24, 0], [0, 0, 0]);
      addSphere(group, w * 0.12, "#ffcf72", [0, h * 0.18, 0], [0, 0, 0], {
        emissive: "#ff9a3d",
        emissiveIntensity: 1.8,
      });
      return group;
    }

    case "pedestal": {
      addRoundedBox(group, w * 0.9, 0.18, d * 0.9, "#6d6670", [0, 0.09, 0]);
      addRoundedBox(group, w * 0.45, h * 0.52, d * 0.45, color, [0, h * 0.26 + 0.18, 0]);
      addRoundedBox(group, w * 0.7, 0.12, d * 0.7, "#7b7480", [0, h * 0.56 + 0.18, 0]);
      return group;
    }

    case "antenna": {
      addCylinder(group, 0.05, 0.06, h, "#5b6370", [0, h * 0.5, 0], [0, 0, 0], 10);
      addBox(group, w * 0.75, 0.04, 0.04, "#778090", [0, h * 0.72, 0]);
      addBox(group, w * 0.55, 0.04, 0.04, "#778090", [0, h * 0.52, 0]);
      addTorus(group, w * 0.18, 0.02, "#95a0b0", [0, h * 0.88, 0], [0, 0, 0]);
      return group;
    }

    case "vent": {
      addRoundedBox(group, w, h * 0.55, d, "#666c77", [0, h * 0.275, 0], [0, 0, 0], 0.04);
      addBox(group, w * 0.78, 0.03, d * 0.7, "#3c4148", [0, h * 0.46, 0]);
      addBox(group, w * 0.78, 0.03, d * 0.7, "#3c4148", [0, h * 0.34, 0]);
      addBox(group, w * 0.78, 0.03, d * 0.7, "#3c4148", [0, h * 0.22, 0]);
      return group;
    }

    case "basket": {
      addCylinder(group, w * 0.42, w * 0.28, h * 0.5, "#94693f", [0, h * 0.25, 0], [0, 0, 0], 18);
      addTorus(group, w * 0.36, 0.03, "#7b5633", [0, h * 0.5, 0], [Math.PI / 2, 0, 0]);
      return group;
    }

    case "root_cluster": {
      addCylinder(group, 0.08, 0.12, h * 0.7, "#5a4533", [-w * 0.12, h * 0.18, 0], [0.8, 0.4, 0.2], 10);
      addCylinder(group, 0.08, 0.12, h * 0.75, "#5a4533", [w * 0.14, h * 0.2, -d * 0.08], [0.6, -0.5, -0.1], 10);
      addCylinder(group, 0.07, 0.1, h * 0.6, "#5a4533", [0, h * 0.16, d * 0.12], [0.4, 0.2, 0.4], 10);
      return group;
    }

    case "vine": {
      addCylinder(group, 0.04, 0.05, h * 0.95, "#42643a", [0, -h * 0.48, 0], [0.08, 0.12, 0.04], 8);
      addSphere(group, 0.06, "#5aa14d", [0.08, -h * 0.32, 0]);
      addSphere(group, 0.06, "#5aa14d", [-0.08, -h * 0.58, 0.04]);
      return group;
    }

    case "booth": {
      addRoundedBox(group, w, h * 0.42, d * 0.55, color, [0, h * 0.21, 0.04]);
      addRoundedBox(group, w, h * 0.46, d * 0.18, color, [0, h * 0.56, -d * 0.16]);
      return group;
    }

    case "bar_counter": {
      addRoundedBox(group, w, h * 0.7, d, color, [0, h * 0.35, 0], [0, 0, 0], 0.08);
      addRoundedBox(group, w * 0.9, 0.08, d * 0.82, "#2a2020", [0, h * 0.72, 0]);
      return group;
    }

    case "kiosk": {
      addRoundedBox(group, w * 0.9, h * 0.58, d * 0.9, "#676767", [0, h * 0.29, 0]);
      addRoundedBox(group, w, 0.12, d, color, [0, h * 0.72, 0]);
      addRoundedBox(group, w * 0.7, 0.08, d * 0.18, "#3a3a3a", [0, h * 0.42, d * 0.41]);
      return group;
    }

    case "shelf": {
      addBox(group, 0.08, h, 0.08, "#5b452d", [-w * 0.42, h * 0.5, 0]);
      addBox(group, 0.08, h, 0.08, "#5b452d", [w * 0.42, h * 0.5, 0]);
      addBox(group, w * 0.9, 0.08, d, color, [0, h * 0.2, 0]);
      addBox(group, w * 0.9, 0.08, d, color, [0, h * 0.5, 0]);
      addBox(group, w * 0.9, 0.08, d, color, [0, h * 0.8, 0]);
      return group;
    }

        case "tree": {
      const trunkHeight = h * 0.42;
      addCylinder(
        group,
        Math.max(0.08, w * 0.08),
        Math.max(0.12, w * 0.12),
        trunkHeight,
        "#5e4128",
        [0, trunkHeight * 0.5, 0],
        [0, 0, 0],
        12,
      );
      addCone(group, Math.max(0.4, w * 0.34), h * 0.28, color, [0, trunkHeight + h * 0.10, 0]);
      addCone(group, Math.max(0.34, w * 0.28), h * 0.24, color, [0, trunkHeight + h * 0.26, 0]);
      addCone(group, Math.max(0.28, w * 0.22), h * 0.18, color, [0, trunkHeight + h * 0.40, 0]);
      return group;
    }

    case "rock_cluster": {
      addRoundedBox(group, w * 0.44, h * 0.58, d * 0.42, color, [-w * 0.16, h * 0.29, 0], [0.1, 0.2, -0.08], 0.08);
      addRoundedBox(group, w * 0.38, h * 0.48, d * 0.36, color, [w * 0.18, h * 0.24, -d * 0.08], [-0.04, -0.2, 0.1], 0.08);
      addRoundedBox(group, w * 0.30, h * 0.36, d * 0.30, color, [0, h * 0.18, d * 0.16], [0.08, 0.08, 0], 0.08);
      return group;
    }

    case "bush": {
      addSphere(group, w * 0.24, color, [-w * 0.18, h * 0.28, 0]);
      addSphere(group, w * 0.28, color, [0, h * 0.34, 0]);
      addSphere(group, w * 0.22, color, [w * 0.18, h * 0.26, d * 0.04]);
      addSphere(group, w * 0.16, "#6a8d46", [0, h * 0.14, -d * 0.14]);
      return group;
    }

    case "banner": {
      const clothDrop = numericParam(params, "cloth_drop", h * 0.75);
      addCylinder(group, 0.04, 0.04, w * 0.9, "#4b4137", [0, -0.06, 0], [0, 0, Math.PI / 2], 8);
      addBox(group, w * 0.82, clothDrop, Math.max(0.04, d), color, [0, -clothDrop * 0.5 - 0.12, 0]);
      addBox(group, 0.08, 0.12, 0.08, "#a8905c", [-w * 0.36, 0, 0]);
      addBox(group, 0.08, 0.12, 0.08, "#a8905c", [w * 0.36, 0, 0]);
      return group;
    }

    case "table_round": {
      addCylinder(group, w * 0.42, w * 0.46, 0.10, color, [0, h * 0.85, 0], [0, 0, 0], 18);
      addCylinder(group, 0.10, 0.12, h * 0.72, "#5c412a", [0, h * 0.38, 0], [0, 0, 0], 10);
      addCylinder(group, w * 0.22, w * 0.26, 0.08, "#4c3421", [0, 0.04, 0], [0, 0, 0], 14);
      return group;
    }

    case "table_long": {
      addBox(group, w, 0.12, d, color, [0, h * 0.88, 0]);
      for (const x of [-w * 0.38, w * 0.38] as const) {
        for (const z of [-d * 0.34, d * 0.34] as const) {
          addBox(group, 0.10, h * 0.78, 0.10, "#5c412a", [x, h * 0.39, z]);
        }
      }
      return group;
    }

    case "chair": {
      addBox(group, w * 0.72, 0.10, d * 0.72, color, [0, h * 0.52, 0]);
      addBox(group, w * 0.72, h * 0.38, 0.10, color, [0, h * 0.78, -d * 0.28]);
      for (const x of [-w * 0.24, w * 0.24] as const) {
        addBox(group, 0.08, h * 0.48, 0.08, "#5a3f29", [x, h * 0.24, d * 0.22]);
        addBox(group, 0.08, h * 0.48, 0.08, "#5a3f29", [x, h * 0.24, -d * 0.22]);
      }
      return group;
    }

    case "couch": {
      addRoundedBox(group, w, h * 0.38, d * 0.78, color, [0, h * 0.26, 0], [0, 0, 0], 0.08);
      addRoundedBox(group, w, h * 0.28, d * 0.18, color, [0, h * 0.56, -d * 0.30], [0, 0, 0], 0.08);
      addRoundedBox(group, w * 0.14, h * 0.28, d * 0.72, color, [-w * 0.43, h * 0.42, 0], [0, 0, 0], 0.06);
      addRoundedBox(group, w * 0.14, h * 0.28, d * 0.72, color, [w * 0.43, h * 0.42, 0], [0, 0, 0], 0.06);
      return group;
    }

    case "bed": {
      addRoundedBox(group, w, h * 0.22, d, "#d9d2c7", [0, h * 0.22, 0], [0, 0, 0], 0.08);
      addRoundedBox(group, w, h * 0.12, d, color, [0, h * 0.40, 0], [0, 0, 0], 0.08);
      addBox(group, w, h * 0.44, 0.10, color, [0, h * 0.52, -d * 0.46]);
      addBox(group, w, h * 0.18, 0.08, "#5c412a", [0, h * 0.18, d * 0.46]);
      for (const x of [-w * 0.42, w * 0.42] as const) {
        for (const z of [-d * 0.42, d * 0.42] as const) {
          addBox(group, 0.08, h * 0.22, 0.08, "#5c412a", [x, h * 0.11, z]);
        }
      }
      return group;
    }

    case "wardrobe": {
      addRoundedBox(group, w, h, d, color, [0, h * 0.5, 0], [0, 0, 0], 0.06);
      addBox(group, 0.05, h * 0.86, d * 0.94, "#4c3425", [0, h * 0.52, d * 0.01]);
      addSphere(group, 0.04, "#c7a96a", [-w * 0.12, h * 0.52, d * 0.48]);
      addSphere(group, 0.04, "#c7a96a", [w * 0.12, h * 0.52, d * 0.48]);
      return group;
    }

    case "window_frame": {
      addBox(group, w, 0.10, d, color, [0, h * 0.92, 0]);
      addBox(group, w, 0.10, d, color, [0, h * 0.08, 0]);
      addBox(group, 0.10, h, d, color, [-w * 0.46, h * 0.5, 0]);
      addBox(group, 0.10, h, d, color, [w * 0.46, h * 0.5, 0]);
      addBox(group, 0.08, h * 0.88, Math.max(0.03, d * 0.5), color, [0, h * 0.5, 0]);
      addBox(group, w * 0.88, 0.08, Math.max(0.03, d * 0.5), color, [0, h * 0.5, 0]);
      addRoundedBox(group, w * 0.84, h * 0.84, Math.max(0.02, d * 0.2), "#89c8ff", [0, h * 0.5, 0], [0, 0, 0], 0.04);
      return group;
    }

    case "door_frame": {
      addBox(group, 0.14, h, d, color, [-w * 0.36, h * 0.5, 0]);
      addBox(group, 0.14, h, d, color, [w * 0.36, h * 0.5, 0]);
      addBox(group, w * 0.86, 0.16, d, color, [0, h * 0.92, 0]);
      return group;
    }

    case "rug": {
      addRoundedBox(group, w, Math.max(0.03, h), d, color, [0, Math.max(0.015, h * 0.5), 0], [0, 0, 0], 0.05);
      addRoundedBox(group, w * 0.82, Math.max(0.01, h * 0.4), d * 0.82, "#d6b66d", [0, Math.max(0.02, h * 0.7), 0], [0, 0, 0], 0.04);
      return group;
    }

    case "cauldron": {
      addHalfSphereBowl(group, w * 0.34, "#40404c", [0, h * 0.36, 0], [Math.PI, 0, 0]);
      addTorus(group, w * 0.30, 0.03, "#2e2e36", [0, h * 0.40, 0], [Math.PI / 2, 0, 0]);
      for (const x of [-w * 0.16, w * 0.16] as const) {
        addBox(group, 0.06, h * 0.24, 0.06, "#2e2e36", [x, h * 0.12, d * 0.10]);
        addBox(group, 0.06, h * 0.24, 0.06, "#2e2e36", [x, h * 0.12, -d * 0.10]);
      }
      addSphere(group, w * 0.16, color, [0, h * 0.30, 0], [0, 0, 0], {
        emissive: color,
        emissiveIntensity: 0.8,
      });
      return group;
    }

    case "potion_bottle": {
      addCylinder(group, w * 0.16, w * 0.22, h * 0.52, "#c7e9ff", [0, h * 0.34, 0], [0, 0, 0], 14);
      addSphere(group, w * 0.18, color, [0, h * 0.24, 0], [0, 0, 0], {
        emissive: color,
        emissiveIntensity: 0.7,
      });
      addCylinder(group, 0.06, 0.06, h * 0.16, "#9d8a64", [0, h * 0.68, 0], [0, 0, 0], 10);
      return group;
    }

    case "desk": {
      addBox(group, w, 0.12, d, color, [0, h * 0.82, 0]);
      for (const x of [-w * 0.38, w * 0.38] as const) {
        for (const z of [-d * 0.34, d * 0.34] as const) {
          addBox(group, 0.10, h * 0.70, 0.10, "#5a3f29", [x, h * 0.35, z]);
        }
      }
      addRoundedBox(group, w * 0.30, h * 0.22, d * 0.42, "#64442b", [w * 0.20, h * 0.56, 0], [0, 0, 0], 0.04);
      return group;
    }

    case "fireplace": {
      addBox(group, w, h * 0.14, d, color, [0, h * 0.07, 0]);
      addBox(group, w * 0.18, h * 0.72, d, color, [-w * 0.34, h * 0.36, 0]);
      addBox(group, w * 0.18, h * 0.72, d, color, [w * 0.34, h * 0.36, 0]);
      addBox(group, w * 0.86, h * 0.16, d, color, [0, h * 0.80, 0]);
      addCone(group, w * 0.16, h * 0.22, "#ff7e2b", [0, h * 0.20, 0], [0, 0, 0]);
      addSphere(group, w * 0.12, "#ffcf72", [0, h * 0.14, 0], [0, 0, 0], {
        emissive: "#ff9a3d",
        emissiveIntensity: 1.8,
      });
      return group;
    }

    case "streetlamp": {
      addCylinder(group, 0.06, 0.08, h * 0.84, "#4a4f5a", [0, h * 0.42, 0], [0, 0, 0], 10);
      addBox(group, w * 0.46, 0.06, 0.06, "#4a4f5a", [w * 0.16, h * 0.82, 0]);
      addRoundedBox(group, w * 0.22, h * 0.18, d * 0.22, "#2d2f36", [w * 0.34, h * 0.70, 0], [0, 0, 0], 0.04);
      addSphere(group, w * 0.10, color, [w * 0.34, h * 0.70, 0], [0, 0, 0], {
        emissive: color,
        emissiveIntensity: 1.1,
      });
      addCylinder(group, w * 0.16, w * 0.20, 0.08, "#343841", [0, 0.04, 0], [0, 0, 0], 14);
      return group;
    }

    case "telescope": {
      addCylinder(group, 0.08, 0.12, w * 0.72, color, [0, h * 0.72, -d * 0.04], [0.2, 0, Math.PI / 2], 12);
      addCylinder(group, 0.05, 0.07, w * 0.18, "#4d3c2d", [w * 0.28, h * 0.76, -d * 0.04], [0.2, 0, Math.PI / 2], 10);
      addCylinder(group, 0.04, 0.04, h * 0.56, "#5e4b39", [0, h * 0.28, 0], [0.3, 0, 0], 10);
      addCylinder(group, 0.03, 0.03, h * 0.50, "#5e4b39", [-w * 0.18, h * 0.22, d * 0.12], [0.6, 0, 0.3], 8);
      addCylinder(group, 0.03, 0.03, h * 0.50, "#5e4b39", [w * 0.18, h * 0.22, d * 0.12], [0.6, 0, -0.3], 8);
      return group;
    }

    case "globe": {
      addSphere(group, w * 0.22, color, [0, h * 0.66, 0], [0, 0, 0], {});
      addTorus(group, w * 0.26, 0.02, "#c1a15a", [0, h * 0.66, 0], [Math.PI / 2, 0, 0]);
      addCylinder(group, 0.06, 0.08, h * 0.42, "#5c412a", [0, h * 0.21, 0], [0, 0, 0], 10);
      addCylinder(group, w * 0.18, w * 0.22, 0.06, "#4c3421", [0, 0.03, 0], [0, 0, 0], 14);
      return group;
    }

    case "portal_frame": {
      addTorus(group, w * 0.34, 0.08, color, [0, h * 0.52, 0], [Math.PI / 2, 0, 0]);
      addTorus(group, w * 0.22, 0.04, "#c6c8ff", [0, h * 0.52, 0], [Math.PI / 2, 0, 0]);
      addSphere(group, w * 0.10, color, [0, h * 0.52, 0], [0, 0, 0], {
        emissive: color,
        emissiveIntensity: 1.4,
      });
      addRoundedBox(group, w * 0.18, h * 0.18, d, "#4a3a6a", [-w * 0.18, h * 0.08, 0], [0, 0, 0], 0.04);
      addRoundedBox(group, w * 0.18, h * 0.18, d, "#4a3a6a", [w * 0.18, h * 0.08, 0], [0, 0, 0], 0.04);
      return group;
    }

    case "dumpster": {
      addRoundedBox(group, w, h * 0.66, d, color, [0, h * 0.33, 0], [0, 0, 0], 0.06);
      addRoundedBox(group, w * 1.02, h * 0.10, d * 1.04, "#3b3f44", [0, h * 0.72, 0], [0.12, 0, 0], 0.04);
      for (const x of [-w * 0.32, w * 0.32] as const) {
        addCylinder(group, 0.05, 0.05, 0.12, "#2b2d30", [x, 0.06, d * 0.34], [Math.PI / 2, 0, 0], 10);
        addCylinder(group, 0.05, 0.05, 0.12, "#2b2d30", [x, 0.06, -d * 0.34], [Math.PI / 2, 0, 0], 10);
      }
      return group;
    }

    case "vending_machine": {
      addRoundedBox(group, w, h, d, "#30343d", [0, h * 0.5, 0], [0, 0, 0], 0.06);
      addRoundedBox(group, w * 0.70, h * 0.52, d * 0.12, color, [0, h * 0.62, d * 0.45], [0, 0, 0], 0.04);
      addRoundedBox(group, w * 0.62, h * 0.18, d * 0.08, "#1a1d22", [0, h * 0.24, d * 0.46], [0, 0, 0], 0.03);
      addBox(group, w * 0.18, h * 0.30, 0.06, "#1a1d22", [w * 0.30, h * 0.42, d * 0.48]);
      return group;
    }

    default:
      return assertNever(templateId);
  }
}