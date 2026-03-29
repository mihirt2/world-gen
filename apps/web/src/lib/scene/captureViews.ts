import type { CompiledSceneManifest } from '@world-gen/scene-schema';

export interface SceneCaptureView {
  view_id: string;
  yaw_deg: number;
  pitch_deg: number;
  distance: number;
  target: [number, number, number];
}

function sceneBounds(manifest: CompiledSceneManifest) {
  const points: Array<[number, number, number]> = [];

  for (const module of manifest.modules) {
    const [x, y, z] = module.transform.position;
    const [w, h, d] = module.size;
    points.push([x - w / 2, y, z - d / 2]);
    points.push([x + w / 2, y + h, z + d / 2]);
  }

  for (const prop of manifest.props) {
    points.push(prop.world_position);
  }

  if (points.length === 0) {
    return {
      minX: -6,
      maxX: 6,
      minY: 0,
      maxY: 6,
      minZ: -6,
      maxZ: 6,
    };
  }

  return {
    minX: Math.min(...points.map((point) => point[0])),
    maxX: Math.max(...points.map((point) => point[0])),
    minY: Math.min(...points.map((point) => point[1])),
    maxY: Math.max(...points.map((point) => point[1])),
    minZ: Math.min(...points.map((point) => point[2])),
    maxZ: Math.max(...points.map((point) => point[2])),
  };
}

export function buildSceneCaptureViews(manifest: CompiledSceneManifest): SceneCaptureView[] {
  const bounds = sceneBounds(manifest);
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = bounds.minY + (bounds.maxY - bounds.minY) * 0.35;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  const radius = Math.max(10, Math.max(spanX, spanZ) * 1.15);
  const target: [number, number, number] = [centerX, centerY, centerZ];
  const closeDistance = Math.max(8, radius * 0.72);

  return [
    { view_id: 'orbit_north_wide', yaw_deg: 0, pitch_deg: 22, distance: radius, target },
    { view_id: 'orbit_ne_wide', yaw_deg: 45, pitch_deg: 22, distance: radius, target },
    { view_id: 'orbit_east_wide', yaw_deg: 90, pitch_deg: 22, distance: radius, target },
    { view_id: 'orbit_nw_wide', yaw_deg: 135, pitch_deg: 22, distance: radius, target },
    { view_id: 'orbit_south_wide', yaw_deg: 180, pitch_deg: 22, distance: radius, target },
    { view_id: 'orbit_sw_wide', yaw_deg: 225, pitch_deg: 22, distance: radius, target },
    { view_id: 'orbit_west_wide', yaw_deg: 270, pitch_deg: 22, distance: radius, target },
    { view_id: 'orbit_se_wide', yaw_deg: 315, pitch_deg: 22, distance: radius, target },
    { view_id: 'hero_front_close', yaw_deg: 0, pitch_deg: 14, distance: closeDistance, target },
    { view_id: 'hero_oblique_close', yaw_deg: 30, pitch_deg: 14, distance: closeDistance, target },
    { view_id: 'hero_side_close', yaw_deg: 90, pitch_deg: 14, distance: closeDistance, target },
    { view_id: 'overview_high', yaw_deg: 0, pitch_deg: 55, distance: Math.max(12, radius * 1.08), target },
  ];
}
