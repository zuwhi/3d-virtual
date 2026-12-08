import type { Rect } from "./siteLayout";

// Geometry helpers for buildings and other oriented rectangles on the site.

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
