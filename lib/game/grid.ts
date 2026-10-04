export interface GridPosition {
  col: number;
  row: number;
}

export interface WorldPoint {
  x: number;
  z: number;
}

// Axis-aligned rectangle on the floor: centre + size along x (width) and z (depth).
export interface Footprint {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface Grid {
  cols: number;
  rows: number;
  cellSize: number;
  minX: number;
  minZ: number;
  // Row-major, 1 = walkable, 0 = blocked.
  walkable: Uint8Array;
}

const EPSILON = 1e-6;

// A cell is blocked when any part of it comes within `margin` of an obstacle
// or of the area's edge, so a point inside a walkable cell always keeps at
// least `margin` of clearance.
export function buildGrid(
  area: { width: number; depth: number },
  obstacles: Footprint[],
  cellSize: number,
  margin: number,
): Grid {
  const cols = Math.round(area.width / cellSize);
  const rows = Math.round(area.depth / cellSize);
  const minX = -area.width / 2;
  const minZ = -area.depth / 2;
  const walkable = new Uint8Array(cols * rows);

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = minX + col * cellSize;
      const x1 = x0 + cellSize;
      const z0 = minZ + row * cellSize;
      const z1 = z0 + cellSize;

      const insideArea =
        x0 >= minX + margin - EPSILON &&
        x1 <= -minX - margin + EPSILON &&
        z0 >= minZ + margin - EPSILON &&
        z1 <= -minZ - margin + EPSILON;

      const hitsObstacle = obstacles.some((o) => {
        const halfW = o.width / 2 + margin;
        const halfD = o.depth / 2 + margin;
        return (
          x0 < o.x + halfW - EPSILON &&
          x1 > o.x - halfW + EPSILON &&
          z0 < o.z + halfD - EPSILON &&
          z1 > o.z - halfD + EPSILON
        );
      });

      walkable[row * cols + col] = insideArea && !hitsObstacle ? 1 : 0;
    }
  }

  return { cols, rows, cellSize, minX, minZ, walkable };
}

export function isWalkable(grid: Grid, col: number, row: number): boolean {
  return (
    col >= 0 &&
    row >= 0 &&
    col < grid.cols &&
    row < grid.rows &&
    grid.walkable[row * grid.cols + col] === 1
  );
}

export function worldToCell(grid: Grid, x: number, z: number): GridPosition {
  return {
    col: Math.floor((x - grid.minX) / grid.cellSize),
    row: Math.floor((z - grid.minZ) / grid.cellSize),
  };
}

export function cellToWorld(grid: Grid, cell: GridPosition): WorldPoint {
  return {
    x: grid.minX + (cell.col + 0.5) * grid.cellSize,
    z: grid.minZ + (cell.row + 0.5) * grid.cellSize,
  };
}

export function isWalkableAt(grid: Grid, x: number, z: number): boolean {
  const { col, row } = worldToCell(grid, x, z);
  return isWalkable(grid, col, row);
}

// Searches outward in square rings and returns the closest walkable cell in
// the first ring that has one.
export function findNearestWalkable(
  grid: Grid,
  cell: GridPosition,
): GridPosition | null {
  const maxRadius = Math.max(grid.cols, grid.rows);
  for (let radius = 0; radius <= maxRadius; radius++) {
    let best: GridPosition | null = null;
    let bestDistance = Infinity;
    for (let dRow = -radius; dRow <= radius; dRow++) {
      for (let dCol = -radius; dCol <= radius; dCol++) {
        if (Math.max(Math.abs(dRow), Math.abs(dCol)) !== radius) continue;
        const col = cell.col + dCol;
        const row = cell.row + dRow;
        if (!isWalkable(grid, col, row)) continue;
        const distance = dCol * dCol + dRow * dRow;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { col, row };
        }
      }
    }
    if (best) return best;
  }
  return null;
}
