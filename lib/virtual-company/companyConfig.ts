// Site coordinates are in metres: x runs west -> east, z runs north -> south
// (the front gate is on the south side). The origin is the north-west corner
// of the main row of production halls.

// The fenced company grounds.
export const SITE = {
  minX: -68,
  maxX: 196,
  minZ: -104,
  maxZ: 156,
} as const;

export const SITE_CENTER = [
  (SITE.minX + SITE.maxX) / 2,
  (SITE.minZ + SITE.maxZ) / 2,
] as const;

// The visitor, at human scale.
export const PLAYER = {
  walkSpeed: 5.5,
  sprintSpeed: 11,
  acceleration: 10,
  turnSharpness: 12,
  radius: 0.5,
  eyeHeight: 1.65,
  // On the gate road just inside the front gate, facing north into the site.
  start: [88.5, 150] as const,
  startYaw: 0,
};

export const CAMERA = {
  fov: 60,
  // Radians of rotation per pixel of mouse movement.
  lookSensitivity: 0.0026,
  // Radians per second when turning with the arrow keys.
  keyTurnSpeed: 1.9,
  // Third-person distance behind the visitor, adjustable with the wheel.
  defaultDistance: 6.5,
  minDistance: 2.5,
  maxDistance: 20,
  // Free camera.
  flySpeed: 32,
  flyBoost: 2.6,
  flyStartHeight: 55,
  flyMinHeight: 2.5,
  flyMaxHeight: 260,
  // How far outside the fence the free camera may travel.
  flyMargin: 180,
};
