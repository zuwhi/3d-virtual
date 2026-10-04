import {
  cellToWorld,
  findNearestWalkable,
  isWalkable,
  isWalkableAt,
  worldToCell,
  type Grid,
  type GridPosition,
  type WorldPoint,
} from "./grid";

const NEIGHBOURS = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
] as const;

// Grid A* over the four orthogonal neighbours with a Manhattan heuristic.
// Returns the cells from `start` to `target` inclusive, or [] if unreachable.
export function findPath(
  start: GridPosition,
  target: GridPosition,
  grid: Grid,
): GridPosition[] {
  if (
    !isWalkable(grid, start.col, start.row) ||
    !isWalkable(grid, target.col, target.row)
  ) {
    return [];
  }

  const { cols, rows } = grid;
  const startIndex = start.row * cols + start.col;
  const targetIndex = target.row * cols + target.col;

  const gScore = new Float32Array(cols * rows).fill(Infinity);
  const fScore = new Float32Array(cols * rows).fill(Infinity);
  const cameFrom = new Int32Array(cols * rows).fill(-1);
  const closed = new Uint8Array(cols * rows);

  const heuristic = (index: number) =>
    Math.abs((index % cols) - target.col) +
    Math.abs(Math.floor(index / cols) - target.row);

  // Binary min-heap of cell indices ordered by fScore. Stale entries are
  // skipped when popped instead of being updated in place.
  const heap: number[] = [];
  const push = (index: number) => {
    let i = heap.length;
    heap.push(index);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (fScore[heap[parent]] <= fScore[heap[i]]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        const right = left + 1;
        let smallest = i;
        if (left < heap.length && fScore[heap[left]] < fScore[heap[smallest]]) smallest = left;
        if (right < heap.length && fScore[heap[right]] < fScore[heap[smallest]]) smallest = right;
        if (smallest === i) break;
        [heap[smallest], heap[i]] = [heap[i], heap[smallest]];
        i = smallest;
      }
    }
    return top;
  };

  gScore[startIndex] = 0;
  fScore[startIndex] = heuristic(startIndex);
  push(startIndex);

  while (heap.length > 0) {
    const current = pop();
    if (closed[current]) continue;
    closed[current] = 1;

    if (current === targetIndex) {
      const path: GridPosition[] = [];
      for (let i = current; i !== -1; i = cameFrom[i]) {
        path.push({ col: i % cols, row: Math.floor(i / cols) });
      }
      return path.reverse();
    }

    const col = current % cols;
    const row = Math.floor(current / cols);
    for (const [dCol, dRow] of NEIGHBOURS) {
      const nCol = col + dCol;
      const nRow = row + dRow;
      if (nCol < 0 || nRow < 0 || nCol >= cols || nRow >= rows) continue;
      const neighbour = nRow * cols + nCol;
      if (closed[neighbour] || grid.walkable[neighbour] !== 1) continue;

      const tentative = gScore[current] + 1;
      if (tentative < gScore[neighbour]) {
        gScore[neighbour] = tentative;
        fScore[neighbour] = tentative + heuristic(neighbour);
        cameFrom[neighbour] = current;
        push(neighbour);
      }
    }
  }

  return [];
}

// Half-width of the corridor that must be clear for a straight shortcut.
const SIGHT_CLEARANCE = 0.1;

function hasLineOfSight(a: WorldPoint, b: WorldPoint, grid: Grid): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const distance = Math.hypot(dx, dz);
  if (distance === 0) return true;

  const sideX = (-dz / distance) * SIGHT_CLEARANCE;
  const sideZ = (dx / distance) * SIGHT_CLEARANCE;
  const steps = Math.ceil(distance / (grid.cellSize / 5));
  for (let i = 0; i <= steps; i++) {
    const x = a.x + (dx * i) / steps;
    const z = a.z + (dz * i) / steps;
    if (
      !isWalkableAt(grid, x, z) ||
      !isWalkableAt(grid, x + sideX, z + sideZ) ||
      !isWalkableAt(grid, x - sideX, z - sideZ)
    ) {
      return false;
    }
  }
  return true;
}

// Turns a click into world-space waypoints for the player to follow.
// A blocked target falls back to the nearest walkable cell. The A* cell path
// is then shortened by skipping every waypoint that can be reached in a
// straight, unobstructed line, so the player doesn't walk in a staircase.
// Returns [] when there is nowhere to go.
export function planRoute(
  from: WorldPoint,
  to: WorldPoint,
  grid: Grid,
): WorldPoint[] {
  const startCell = findNearestWalkable(grid, worldToCell(grid, from.x, from.z));
  const clickedCell = worldToCell(grid, to.x, to.z);
  const targetIsWalkable = isWalkable(grid, clickedCell.col, clickedCell.row);
  const targetCell = targetIsWalkable
    ? clickedCell
    : findNearestWalkable(grid, clickedCell);
  if (!startCell || !targetCell) return [];

  const cells = findPath(startCell, targetCell, grid);
  if (cells.length === 0) return [];

  // Walk from the player's actual position rather than its cell centre, and
  // finish on the exact clicked point when that point is walkable.
  const points: WorldPoint[] = [
    { x: from.x, z: from.z },
    ...cells.slice(1).map((cell) => cellToWorld(grid, cell)),
  ];
  if (targetIsWalkable) {
    const destination = { x: to.x, z: to.z };
    if (points.length > 1) points[points.length - 1] = destination;
    else points.push(destination);
  }

  const route: WorldPoint[] = [];
  let i = 0;
  while (i < points.length - 1) {
    // Consecutive points are always mutually reachable, so i + 1 is the fallback.
    let next = i + 1;
    for (let j = points.length - 1; j > i + 1; j--) {
      if (hasLineOfSight(points[i], points[j], grid)) {
        next = j;
        break;
      }
    }
    route.push(points[next]);
    i = next;
  }
  return route;
}
