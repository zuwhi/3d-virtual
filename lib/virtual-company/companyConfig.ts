import { spread } from "./buildings";
import { PARKING_OUTLINE, SITE_OUTLINE } from "./siteLayout";

// Site coordinates are in metres: x runs west -> east, z runs north -> south
// (the front gate is on the south side). The origin is the north-west corner
// of the main row of production halls.

// The box around the fenced company grounds and the parking compound across
// the road (the fences are the polygons SITE_OUTLINE and PARKING_OUTLINE in
// siteLayout.ts).
const SITE_POINTS = [...SITE_OUTLINE, ...PARKING_OUTLINE];
export const SITE = {
  minX: Math.min(...SITE_POINTS.map(([x]) => x)),
  maxX: Math.max(...SITE_POINTS.map(([x]) => x)),
  minZ: Math.min(...SITE_POINTS.map(([, z]) => z)),
  maxZ: Math.max(...SITE_POINTS.map(([, z]) => z)),
} as const;

export const SITE_CENTER = [
  (SITE.minX + SITE.maxX) / 2,
  (SITE.minZ + SITE.maxZ) / 2,
] as const;

// The free camera the campus is explored with.
export const CAMERA = {
  fov: 60,
  // Starts high over the main gate, looking north over the site.
  start: [90, 125] as [number, number], // TEMP-VIEW
  startHeight: 470, // TEMP-VIEW
  startYaw: 0,
  startPitch: -1.5707, // TEMP-VIEW
  // Radians of rotation per pixel of mouse movement.
  lookSensitivity: 0.0026,
  // Radians per second when turning with the arrow keys.
  keyTurnSpeed: 1.9,
  flySpeed: 32,
  flyBoost: 2.6,
  // Low enough for a view from street level.
  flyMinHeight: 1.7,
  flyMaxHeight: 900, // TEMP-VIEW
  // How far outside the fence the camera may travel.
  flyMargin: 180,
};
