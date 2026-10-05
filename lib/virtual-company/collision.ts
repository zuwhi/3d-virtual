import { BUILDINGS, totalHeight, type BuildingData } from "./buildings";
import { SITE } from "./companyConfig";
import { OBSTACLES, type Rect } from "./siteLayout";

// Collision for the company grounds. Buildings can be rotated, so each
// obstacle is an oriented rectangle and the visitor is a circle. (The office
// uses a walkability grid instead, which suits its axis-aligned furniture.)

const toRect = ({ position, size, rotation }: BuildingData): Rect => ({
  x: position[0],
  z: position[1],
  width: size[0],
  depth: size[1],
  rotation,
});

const BUILDING_VOLUMES = BUILDINGS.map((building) => ({
  rect: toRect(building),
  height: totalHeight(building),
}));

const SOLIDS: Rect[] = [...BUILDING_VOLUMES.map((volume) => volume.rect), ...OBSTACLES];

// A world point in the rectangle's own frame (undoing its rotation).
function toLocal(rect: Rect, x: number, z: number): [number, number] {
  const dx = x - rect.x;
  const dz = z - rect.z;
  const angle = rect.rotation ?? 0;
  if (angle === 0) return [dx, dz];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [dx * cos - dz * sin, dx * sin + dz * cos];
}

// Distance from a point to the rectangle's edge; 0 when the point is inside.
export function distanceToRect(rect: Rect, x: number, z: number): number {
  const [lx, lz] = toLocal(rect, x, z);
  const outsideX = Math.max(Math.abs(lx) - rect.width / 2, 0);
  const outsideZ = Math.max(Math.abs(lz) - rect.depth / 2, 0);
  return Math.hypot(outsideX, outsideZ);
}

// True when a point in space is inside (or within `margin` of) a building.
// Used to stop the third-person camera from ending up behind a wall.
export function isInsideBuilding(x: number, y: number, z: number, margin: number): boolean {
  for (const volume of BUILDING_VOLUMES) {
    if (y < volume.height + margin && distanceToRect(volume.rect, x, z) < margin) return true;
  }
  return false;
}

function pushOut(position: { x: number; z: number }, radius: number, rect: Rect) {
  const [lx, lz] = toLocal(rect, position.x, position.z);
  const halfW = rect.width / 2;
  const halfD = rect.depth / 2;
  const nearestX = Math.max(-halfW, Math.min(halfW, lx));
  const nearestZ = Math.max(-halfD, Math.min(halfD, lz));
  let pushX = lx - nearestX;
  let pushZ = lz - nearestZ;
  const distance = Math.hypot(pushX, pushZ);

  if (distance >= radius) return;
  if (distance > 0) {
    // Outside but overlapping: move straight away from the nearest point.
    const scale = (radius - distance) / distance;
    pushX *= scale;
    pushZ *= scale;
  } else {
    // Centre is inside: leave through the nearest wall.
    const toEdgeX = halfW - Math.abs(lx);
    const toEdgeZ = halfD - Math.abs(lz);
    if (toEdgeX < toEdgeZ) {
      pushX = Math.sign(lx || 1) * (toEdgeX + radius);
      pushZ = 0;
    } else {
      pushX = 0;
      pushZ = Math.sign(lz || 1) * (toEdgeZ + radius);
    }
  }

  // Rotate the correction back into world space.
  const angle = rect.rotation ?? 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  position.x += pushX * cos + pushZ * sin;
  position.z += -pushX * sin + pushZ * cos;
}

// Moves the position out of anything solid and keeps it inside the fence.
// Because corrections are along the surface normal, the visitor slides along
// walls rather than stopping dead.
export function resolveCollisions(position: { x: number; z: number }, radius: number): void {
  // Two passes settle the corner where two buildings come close.
  for (let pass = 0; pass < 2; pass++) {
    for (const solid of SOLIDS) pushOut(position, radius, solid);
  }
  position.x = Math.max(SITE.minX + radius + 0.3, Math.min(SITE.maxX - radius - 0.3, position.x));
  position.z = Math.max(SITE.minZ + radius + 0.3, Math.min(SITE.maxZ - radius - 0.3, position.z));
}
