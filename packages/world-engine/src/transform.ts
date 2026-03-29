import { Euler, Vector3 as ThreeVector3 } from "three";

import type { Transform, Vector3 } from "@world-gen/scene-schema";

function toThreeVector3(value: Vector3): ThreeVector3 {
  return new ThreeVector3(value[0], value[1], value[2]);
}

function fromThreeVector3(value: ThreeVector3): Vector3 {
  return [value.x, value.y, value.z];
}

export function addVector3(a: Vector3, b: Vector3): Vector3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function transformPoint(localPoint: Vector3, transform: Transform): Vector3 {
  const point = toThreeVector3(localPoint);
  const scale = toThreeVector3(transform.scale);
  const position = toThreeVector3(transform.position);
  const rotation = new Euler(
    transform.rotation[0],
    transform.rotation[1],
    transform.rotation[2],
    "XYZ",
  );

  point.multiply(scale);
  point.applyEuler(rotation);
  point.add(position);

  return fromThreeVector3(point);
}

export function distanceBetweenPoints(a: Vector3, b: Vector3): number {
  return toThreeVector3(a).distanceTo(toThreeVector3(b));
}

export function footprintBounds(transform: Transform, size: Vector3) {
  const halfX = size[0] / 2;
  const halfZ = size[2] / 2;
  const corners: Vector3[] = [
    [-halfX, 0, -halfZ],
    [halfX, 0, -halfZ],
    [-halfX, 0, halfZ],
    [halfX, 0, halfZ],
  ];
  const worldCorners = corners.map((corner) => transformPoint(corner, transform));

  return {
    minX: Math.min(...worldCorners.map((corner) => corner[0])),
    maxX: Math.max(...worldCorners.map((corner) => corner[0])),
    minZ: Math.min(...worldCorners.map((corner) => corner[2])),
    maxZ: Math.max(...worldCorners.map((corner) => corner[2])),
  };
}
