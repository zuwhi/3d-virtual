// World units are roughly metres. The room is centred on the origin:
// x runs left -> right, z runs back wall (windows) -> front (open side).
export const ROOM = {
  width: 24,
  depth: 16,
  wallHeight: 4,
  wallThickness: 0.2,
} as const;

// Side length of one cell of the walkability grid. Must divide the room size.
export const GRID_CELL_SIZE = 0.5;

// Camera sits on the +x/+y/+z diagonal, so the back and left walls are visible
// and the front and right sides of the room stay open.
export const CAMERA_OFFSET = [20, 20, 20] as const;
export const CAMERA_ZOOM = 55;
// Viewports narrower than this (in px) zoom out proportionally.
export const CAMERA_FULL_ZOOM_WIDTH = 900;
// Higher = camera catches up with the player faster.
export const CAMERA_FOLLOW_SHARPNESS = 4;
