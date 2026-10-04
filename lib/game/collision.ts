import { buildGrid, isWalkableAt, type Grid } from "./grid";
import { GRID_CELL_SIZE, ROOM } from "./officeConfig";
import { OBSTACLES } from "./officeLayout";
import { PLAYER_RADIUS } from "./playerConfig";

// The one walkability map for the office. Keyboard collision, click-to-move
// targets and A* all read this grid, so they can never disagree.
export const OFFICE_GRID: Grid = buildGrid(
  ROOM,
  OBSTACLES,
  GRID_CELL_SIZE,
  PLAYER_RADIUS,
);

// Applies a movement step, refusing any axis that would end in a blocked
// cell. Resolving the axes separately lets the player slide along walls and
// furniture instead of sticking to them.
export function moveWithCollision(
  position: { x: number; z: number },
  dx: number,
  dz: number,
  grid: Grid = OFFICE_GRID,
): void {
  if (isWalkableAt(grid, position.x + dx, position.z)) position.x += dx;
  if (isWalkableAt(grid, position.x, position.z + dz)) position.z += dz;
}
