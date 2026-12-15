import { BUILDINGS, HI_FRAME, LAYOUT_SPREAD, frameToSite, parkingSite, spread, type Frame } from "./buildings";

// Everything on the grounds that is not a building: the fence line, roads,
// lawns, trees and the fields around the site. Read by the environment
// renderer, the minimap and collision. Same coordinates as buildings.ts:
// every value below is written as measured and moved apart by
// LAYOUT_SPREAD as it is built, so roads and lawns widen with the gaps.

export interface Rect {
  // Centre [x, z] and size [width along x, depth along z].
  x: number;
  z: number;
  width: number;
  depth: number;
  // Anticlockwise seen from above, in radians.
  rotation?: number;
}

export type Point = [number, number];

const k = LAYOUT_SPREAD;

const rect = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({
  x: ((minX + maxX) / 2) * k,
  z: ((minZ + maxZ) / 2) * k,
  width: (maxX - minX) * k,
  depth: (maxZ - minZ) * k,
});

// A rectangle laid out in a turned frame (see buildings.ts).
const frameRect = (frame: Frame, u0: number, u1: number, v0: number, v1: number): Rect => {
  const [x, z] = spread(...frameToSite(frame, (u0 + u1) / 2, (v0 + v1) / 2));
  return { x, z, width: (u1 - u0) * k, depth: (v1 - v0) * k, rotation: frame.rotation };
};

// The four corners of a rectangle, anticlockwise seen from above starting
// at its north-west corner (in its own frame).
export function rectCorners(r: Rect): Point[] {
  const cos = Math.cos(r.rotation ?? 0);
  const sin = Math.sin(r.rotation ?? 0);
  const hw = r.width / 2;
  const hd = r.depth / 2;
  return ([[-hw, -hd], [-hw, hd], [hw, hd], [hw, -hd]] as Point[]).map(([u, v]) => [
    r.x + u * cos + v * sin,
    r.z - u * sin + v * cos,
  ]);
}

const hi = (u: number, v: number) => spread(...frameToSite(HI_FRAME, u, v));

// The south fence runs straight along the front of the site, as in the
// reference render, with a pavement and the public road outside it.
const FRONT_Z = 211;
const SOUTH_WEST: Point = spread(-4, FRONT_Z);
const SOUTH_EAST: Point = spread(255.5, FRONT_Z);

// The fence line at a given x on the south side.
export const southFenceZ = (x: number) =>
  SOUTH_WEST[1] + ((x - SOUTH_WEST[0]) / (SOUTH_EAST[0] - SOUTH_WEST[0])) * (SOUTH_EAST[1] - SOUTH_WEST[1]);

// Openings in the south fence. The vehicle gate, a railing leaf in the same
// style as the fence, closes the drive between the gate canopy and the main
// office.
const GATE_X = [163, 168] as const;
export const GATE = { minX: GATE_X[0] * k, maxX: GATE_X[1] * k };

const wallX = (id: string, side: -1 | 1) => {
  const building = BUILDINGS.find((b) => b.id === id);
  if (!building) throw new Error(`No building "${id}"`);
  return building.position[0] + (side * building.size[0]) / 2;
};

// Rectangular cutouts on the south front excluding the two non-company plots
// flanking Main Office / Kantin:
// - ENCLAVE (west): tree belt east of Ruang Teknisi (N) + Gate Canopy
// - EAST_ENCLAVE (east): tree belt east of Main Office (R) and Kantin (M)
// The campus boundary fence turns straight north, west and south around each
// plot so both open directly onto the public street outside the site.
export const ENCLAVE = {
  west: Math.max(wallX("technical-room", 1), wallX("gatehouse", 1)) + 1.62,
  east: GATE.minX,
  north: 119.3 * k - 0.45,
  south: FRONT_Z * k,
} as const;

export const EAST_ENCLAVE = {
  west: 222.15 * k,
  east: 233.7 * k + 1.08,
  north: 119.7 * k - 0.55,
  south: FRONT_Z * k,
} as const;

// The fence around the grounds, clockwise seen from above (x east, z south),
// as traced from the satellite photo: the west wing sticks out to the west,
// the north-west cluster and Production H/I reach north, the north-east corner
// is cut back behind the panel room, and the south front steps straight north
// around the two non-company enclaves (east tree belt, and west tree belt +
// gate canopy) before running west to the south-west corner.
export const SITE_OUTLINE: Point[] = [
  spread(-84, -27),
  spread(-31, -27),
  spread(-31, -72),
  spread(14, -79),
  hi(-9, -70),
  hi(-9, -116),
  hi(96, -116),
  hi(96, 4),
  spread(170, -18),
  spread(247, -18),
  spread(247, 122),
  spread(255.5, 122),
  SOUTH_EAST,
  [EAST_ENCLAVE.east, southFenceZ(EAST_ENCLAVE.east)],
  [EAST_ENCLAVE.east, EAST_ENCLAVE.north],
  [EAST_ENCLAVE.west, EAST_ENCLAVE.north],
  [EAST_ENCLAVE.west, southFenceZ(EAST_ENCLAVE.west)],
  [ENCLAVE.east, southFenceZ(ENCLAVE.east)],
  [ENCLAVE.east, ENCLAVE.north],
  [ENCLAVE.west, ENCLAVE.north],
  [ENCLAVE.west, southFenceZ(ENCLAVE.west)],
  SOUTH_WEST,
  spread(-4, 56),
  spread(-84, 56),
];

// The side gate, as in the entrance photo: a wide opening between brick
// wings, at the foot of the drive between the warehouse (Gudang Material S)
// and Ruang Teknisi (N), with the monument on a median up the drive. These
// are in site metres (already spread), taken from the two buildings.
const DRIVE_WEST = wallX("material-store", 1);
const DRIVE_EAST = wallX("technical-room", -1);
const DRIVE_X = (DRIVE_WEST + DRIVE_EAST) / 2;
// The drive's asphalt, edge to edge.
export const DRIVE = { west: DRIVE_WEST + 0.5, east: DRIVE_EAST - 0.5 };
export const SIDE_GATE = {
  // The opening.
  minX: DRIVE_X - 7.9,
  maxX: DRIVE_X + 7.9,
  // Brick wings either side of it, along the fence line.
  leftWing: 6.2,
  rightWing: 6.4,
};
// The monument stands on a round island at the south end of the median,
// with a zebra crossing either side of it.
export const MONUMENT = { x: DRIVE_X, z: 212, island: 2.6 };
// Planted strip up the middle of the drive behind the monument.
export const MEDIAN = { x: DRIVE_X, z0: 150, z1: MONUMENT.z - 2.3, width: 1.8 };
const SHRUB_STEP = 3.2;
export const MEDIAN_SHRUBS: [number, number][] = Array.from(
  { length: Math.floor((MEDIAN.z1 - MEDIAN.z0 - 1) / SHRUB_STEP) + 1 },
  (_, i) => [MEDIAN.x, MEDIAN.z0 + 0.8 + i * SHRUB_STEP],
);

// A rectangle in site metres (not spread again).
const siteRect = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({
  x: (minX + maxX) / 2,
  z: (minZ + maxZ) / 2,
  width: maxX - minX,
  depth: maxZ - minZ,
});

// ------------------------------------------------------------ parking
//
// The ground of the parking compound across the road (the sheds are in
// buildings.ts), written in the pixels of its aerial photo like the sheds.
const pp = (points: [number, number][]): Point[] => points.map(([x, y]) => parkingSite(x, y));
const parkingRect = (px0: number, px1: number, py0: number, py1: number): Rect => {
  const [x0, z0] = parkingSite(px0, py0);
  const [x1, z1] = parkingSite(px1, py1);
  return siteRect(x0, x1, z0, z1);
};

// Boundary of the compound, a low blue-and-white kerb wall, open where the
// central road and the east road meet the public road (PARKING_OPENINGS:
// indices of the edges left open).
export const PARKING_OUTLINE: Point[] = pp([
  [150, 65], [745, 65], [850, 65], [1478, 65], [1522, 65],
  [1522, 900], [1514, 928], [1496, 945], [1470, 952],
  [150, 952], [100, 942], [65, 907], [45, 852],
  [45, 685], [280, 685], [280, 295], [205, 295], [205, 210], [150, 210],
]);
export const PARKING_OPENINGS = new Set([1, 3]);

// Paving: the west block round and under its sheds, and the pads of the
// east sheds. The rest inside the boundary is lawn.
export const PARKING_PAVING: Point[][] = [
  pp([[150, 65], [745, 65], [745, 952], [150, 952], [100, 942], [65, 907], [45, 852], [45, 685], [280, 685], [280, 295], [205, 295], [205, 210], [150, 210]]),
  pp([[855, 275], [1478, 275], [1478, 468], [855, 468]]),
  pp([[1022, 468], [1478, 468], [1478, 878], [1022, 878]]),
];
// The central road from the public road down to the south fence, and the
// narrow road down the east side.
export const PARKING_ROADS: Rect[] = [parkingRect(745, 850, 60, 952), parkingRect(1478, 1516, 60, 948)];
// Zebra crossings: across the central road between the west sheds, and
// across the public road west of the compound.
export const PARKING_CROSSINGS = {
  central: parkingRect(748, 847, 365, 383),
  publicRoad: parkingRect(275, 297, -33, 60),
};
// Basketball court at the west end of the yard, and two painted bays.
export const PARKING_COURT = parkingRect(80, 130, 720, 810);
export const PARKING_MARKS: Rect[] = [parkingRect(465, 480, 868, 905), parkingRect(650, 665, 868, 905)];

const PARKING_TREES: Tree[] = [
  // Row along the south edge of the yard.
  ...Array.from({ length: 9 }, (_, i) => parkingSite(262 + i * 55, 932)),
  // Round the curved west corner.
  ...pp([[28, 700], [24, 745], [28, 792], [42, 838], [68, 882], [104, 914], [142, 934]]),
].map(([x, z], i) => ({ x, z, scale: i < 9 ? 0.6 : 0.45 }));

export const ROADS: Rect[] = [
  // Front yard between the main row and the south row.
  rect(25, 239.6, 100.5, 118.5),
  rect(-4, 25, 100.5, 104.2),
  // West road, from the west wing down past Y, X and Mabes.
  rect(-4, 0, 56, 199),
  // Ring road round the west wing.
  rect(-83.5, -6, -25.5, -21.5),
  rect(-83.5, -78, -25.5, 55.5),
  rect(-83.5, -4, 52.5, 55.5),
  // Road west of Building P, and the road between P / L2 and Building Z.
  rect(-31, -28, -72, -25.5),
  rect(-28, 72, -26, -23),
  // Production H/I: west, north and east roads and the yard to the south.
  // (L1, L2 and the north store reach right up to H, so the west road only
  // runs north of them.)
  frameRect(HI_FRAME, -8, -2, -115.5, -82),
  frameRect(HI_FRAME, -8, 95, -115.5, -111),
  frameRect(HI_FRAME, 90, 95, -111, 7),
  frameRect(HI_FRAME, -2, 90, 0.5, 3.5),
  // Road behind the panel room, and the narrow road down the east side of
  // Factory A.
  rect(165, 246.5, -19.5, -15.5),
  rect(236.3, 239.6, -13.5, 122),
  // Lanes between the halls of the south row, and the road along the
  // inside of the south fence up to the gatehouse.
  rect(38.5, 46, 118.5, 180),
  siteRect(DRIVE.west, DRIVE.east, 118.5 * k, 199.5 * k),
  // (It passes north of the gate office, which stands against the fence.)
  rect(0, 102.5, 199.5, 209.5),
  rect(102.5, 134, 199.5, 202.5),
  // Through the side gate out to the public road.
  siteRect(SIDE_GATE.minX, SIDE_GATE.maxX, 209.5 * k, (FRONT_Z + 3) * k),
  // Parking compound across the road.
  ...PARKING_ROADS,
  // Gate road, running straight from the front yard road down alongside the
  // yellow bamboo planter and office to the vehicle gate and public road; the
  // road across the front of the office; and the road down its east side.
  siteRect(ENCLAVE.east + 0.98, GATE.maxX, 118.5 * k, FRONT_Z * k),
  siteRect(GATE.minX, GATE.maxX, FRONT_Z * k, (FRONT_Z + 3) * k),
  rect(168, 222, 201.5, 205),
  rect(217.8, 222, 168, 201.5),
];

// Drop-off in front of the main office: a half-ring of road curving up to
// the portico from the front road, round a half-round lawn.
export const DROP_OFF = { x: 191.8 * k, z: 201.5 * k, inner: 2.8, outer: 6.3 };

// Pavement along the outside of the south fence, broken by the side gate, both
// non-company enclave entrances and the vehicle gate road, and the public road
// beyond it.
export const PAVEMENTS: Rect[] = [
  siteRect(-4 * k, SIDE_GATE.minX, FRONT_Z * k, (FRONT_Z + 3) * k),
  siteRect(SIDE_GATE.maxX, ENCLAVE.west, FRONT_Z * k, (FRONT_Z + 3) * k),
  siteRect(GATE.maxX, EAST_ENCLAVE.west, FRONT_Z * k, (FRONT_Z + 3) * k),
  siteRect(EAST_ENCLAVE.east, 255.5 * k, FRONT_Z * k, (FRONT_Z + 3) * k),
];
export const PUBLIC_ROAD: Rect = rect(-500, 600, FRONT_Z + 3, FRONT_Z + 12);

export interface Tree {
  x: number;
  z: number;
  scale: number;
}

function treeLine(fromX: number, toX: number, fromZ: number, toZ: number, count: number, seed: number, size = 1): Tree[] {
  return Array.from({ length: count }, (_, index) => {
    const t = count === 1 ? 0 : index / (count - 1);
    return {
      x: (fromX + (toX - fromX) * t) * k,
      z: (fromZ + (toZ - fromZ) * t) * k,
      // Deterministic size variation, so the scene is the same on every load.
      scale: (0.85 + (((index + seed) * 37) % 10) / 22) * size,
    };
  });
}

// The two tree belts either side of the canteen and the main office, and
// the garden between them, as in the render and the site plan. The west belt
// and the canopy hedge align cleanly inside the straight rectangular enclave.
const BELT_WEST = rect(152.7, 162.4, 119.3, 176.7);
const BELT_EAST = rect(222.6, 233.7, 119.7, 204);
const GARDEN = rect(170, 212, 153.5, 168);
// In front of the office: lawns either side of the drop-off, and a lawn
// strip along the fence.
const OFFICE_LAWN_WEST = rect(169, 185.3, 194.2, 201);
const OFFICE_LAWN_EAST = rect(198.3, 216.8, 194.2, 201);
const FRONT_STRIP = rect(169, 221.5, 205.6, FRONT_Z - 0.6);
// Hedge strip between the gate canopy and the enclave's east boundary wall.
const CANOPY_HEDGE = rect(160.3, 162.4, 177, FRONT_Z - 0.6);

export const TREES: Tree[] = [
  // Tree belts, two staggered rows each.
  ...treeLine(155.5, 155.5, 122, 174, 10, 1),
  ...treeLine(161, 161, 124.5, 171.5, 9, 2),
  ...treeLine(225, 225, 122.5, 201, 14, 3),
  ...treeLine(231, 231, 125, 198, 13, 4),
  // Garden between the canteen and the office: two rows of three.
  ...treeLine(179, 203, 157.5, 157.5, 3, 5),
  ...treeLine(179, 203, 164.5, 164.5, 3, 6),
  // Front of the office: a row along the fence, small trees either side of
  // the drop-off, and the hedge trees beside the gate canopy.
  ...treeLine(172.5, 218, 208.2, 208.2, 10, 8, 0.55),
  ...treeLine(171.5, 183, 197.6, 197.6, 4, 9, 0.38),
  ...treeLine(200.5, 214.5, 197.6, 197.6, 4, 10, 0.38),
  ...treeLine(161.5, 161.5, 180, 208, 6, 11, 0.5),
  // Clipped shrubs along the median.
  ...MEDIAN_SHRUBS.map(([x, z]) => ({ x, z, scale: 0.18 })),
  ...PARKING_TREES,
];

// Grass inside the fence.
export const LAWNS: Rect[] = [
  BELT_WEST,
  BELT_EAST,
  GARDEN,
  OFFICE_LAWN_WEST,
  OFFICE_LAWN_EAST,
  FRONT_STRIP,
  CANOPY_HEDGE,
  // Strip between the east enclave boundary wall and the east hall.
  rect(235.2, 238.5, 124, 180.7),
  // Lawn north of Building L1.
  rect(16, 42, -72, -58.5),
  // Verge west of Factory F and south of the west wing.
  rect(-4, 0, 13, 52.5),
];

export interface Field extends Rect {
  color: string;
}

// Rice fields and farmland around the factory, as in the aerial photos.
export const FIELDS: Field[] = [
  { ...rect(-420, -100, -260, 40), color: "#7fb65c" },
  { ...rect(-420, -100, 48, 230), color: "#98c56d" },
  { ...rect(-260, -40, -420, -270), color: "#b9c97c" },
  { ...rect(-30, 120, -420, -160), color: "#86bd63" },
  { ...rect(180, 500, -420, -170), color: "#a6cb7b" },
  { ...rect(270, 500, -160, 60), color: "#79b157" },
  { ...rect(270, 500, 70, 200), color: "#94c16b" },
  { ...rect(-420, 120, 245, 480), color: "#8dc067" },
  { ...rect(130, 500, 255, 480), color: "#7cb45a" },
];

// Things other than buildings that the visitor cannot walk through.
export const OBSTACLES: Rect[] = [];
