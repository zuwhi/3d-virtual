// The buildings of the campus: where each one stands and what kind of
// structure it is. The 3D code builds each exterior from this data.
//
// Positions and sizes are measured from the satellite photo (straightened by
// 4.9° to line up with the building grid, at 3.0 px per metre), with the
// hall divisions and names taken from the site plan. Roof forms, bay counts,
// solar panels and colours follow the reference render. Heights are not in
// any reference; they are estimates from the drone photo. See
// docs/virtual-company-audit.md for the measurements.
//
// Coordinates are metres: x runs west -> east, z runs north -> south, and the
// origin is the north-west corner of the main row of halls (the west wall of
// Factory F on the line of the north walls of Factories E-A). A positive
// rotation turns a building anticlockwise as seen from above.
//
// Everything below is written in the measured positions. LAYOUT_SPREAD then
// moves the whole layout apart (buildings keep their size), which widens
// every road and the space between buildings by the same proportion; 1 is
// the layout exactly as measured. Site features in siteLayout.ts use the
// same factor, so roads and lawns still fill the gaps.
export const LAYOUT_SPREAD = 1.18;

// A measured site position, moved apart by LAYOUT_SPREAD.
export const spread = (x: number, z: number): [number, number] => [x * LAYOUT_SPREAD, z * LAYOUT_SPREAD];

// Which roof slopes carry solar panels. A hall's slopes face east and west
// when its ridge runs north-south, north and south when it runs east-west.
export type SolarLayout = "both" | "east" | "west" | "north" | "south" | "grid";

export type BuildingStyle =
  // Steel portal-frame hall: corrugated cladding on a concrete plinth and one
  // pitched roof per bay. `ridge` is the axis the ridges run along, in the
  // building's own frame; roller doors are on the south (ridge z) or east
  // (ridge x) gable end.
  | {
      kind: "hall";
      bays: number;
      ridge: "x" | "z";
      cladding: "blue" | "white";
      roof: "blue" | "lightBlue";
      solar?: SolarLayout;
      // Staff building rather than a production hall: glazing and glass
      // doors instead of roller shutters.
      glazed?: boolean;
      // Depth, in metres, of a two-storey office built onto the door end.
      frontOffice?: number;
    }
  // Multi-storey block with ribbon windows; hipped or flat roof. A flat roof
  // can carry a pale roof-light panel.
  | { kind: "office"; storeys: number; roof: "hip" | "flat"; roofColor?: RoofColor; rooflight?: boolean }
  // Flat white roof on steel posts, open underneath.
  | { kind: "canopy" }
  // Office block wrapped around open courtyards set one behind the other
  // along z.
  | { kind: "courtyard"; storeys: number; courts: number; roofColor?: RoofColor }
  // Barrel-vaulted roof over the lane between two halls; open underneath.
  // `height` is the springing line, the size is the lane it covers.
  | { kind: "vault" }
  // Water treatment: open concrete basins, a pump shed and tanks.
  | { kind: "treatment" }
  // Small glazed guard post.
  | { kind: "kiosk" };

// Hipped roof covering, or the cap of a flat roof.
export type RoofColor = "dark" | "navy" | "grey" | "white";

export interface BuildingData {
  id: string;
  name: string;
  // Centre of the footprint, [x, z] in site coordinates.
  position: [number, number];
  // Footprint [width along x, depth along z] before rotation.
  size: [number, number];
  // Rotation around the vertical axis, in radians.
  rotation?: number;
  // Height of the walls up to the eaves.
  height: number;
  style: BuildingStyle;
  // Edge kept in line with its neighbours when the layout is spread: the
  // fronts of the main row, the north ends of the south row. Default: centre.
  anchor?: "north" | "south";
  // A covered lane: the two buildings it spans, west one first (in its own
  // frame). It is refitted to the gap between them after spreading.
  joins?: [string, string];
}

type Placement = Pick<BuildingData, "position" | "size" | "rotation">;

// Footprint from its west, east, north and south edges.
const span = (minX: number, maxX: number, minZ: number, maxZ: number): Placement => ({
  position: [(minX + maxX) / 2, (minZ + maxZ) / 2],
  size: [maxX - minX, maxZ - minZ],
});

// A turned group of buildings shares a frame: an origin corner and a
// rotation. Inside it, u runs along the turned x axis and v along the turned
// z axis, so neighbours stay square to each other however the frame turns.
export interface Frame {
  origin: [number, number];
  rotation: number;
}

export function frameToSite(frame: Frame, u: number, v: number): [number, number] {
  const cos = Math.cos(frame.rotation);
  const sin = Math.sin(frame.rotation);
  return [frame.origin[0] + u * cos + v * sin, frame.origin[1] - u * sin + v * cos];
}

const inFrame = (frame: Frame, u0: number, u1: number, v0: number, v1: number): Placement => ({
  position: frameToSite(frame, (u0 + u1) / 2, (v0 + v1) / 2),
  size: [u1 - u0, v1 - v0],
  rotation: frame.rotation,
});

// Production H and I, turned 13.5° off the main grid. The origin is the
// south-west corner of H; v is negative northward.
export const HI_FRAME: Frame = { origin: [75.8, -11.8], rotation: 0.236 };

// Main row, west to east, as [west wall, east wall]. Factory F stops 12.8 m
// short of the others at its north end.
const MAIN_ROW = {
  F: [0, 34.5],
  E: [39.3, 80.9],
  D: [85.7, 127.9],
  C: [134.6, 167.9],
  B: [171.1, 200.5],
  A: [204, 236],
} as const;
export const MAIN_ROW_DEPTH = 100;
const F_NORTH = 12.8;
const MAIN_EAVES = 9;

const mainHall = (letter: keyof typeof MAIN_ROW, cladding: "blue" | "white"): BuildingData => {
  const [west, east] = MAIN_ROW[letter];
  return {
    id: `factory-${letter.toLowerCase()}`,
    name: `Factory ${letter}`,
    ...span(west, east, letter === "F" ? F_NORTH : 0, MAIN_ROW_DEPTH),
    height: MAIN_EAVES,
    style: { kind: "hall", bays: 1, ridge: "z", cladding, roof: "blue" },
    anchor: "south",
  };
};

// The barrel vault over the lane between two neighbouring main halls.
const mainVault = (west: keyof typeof MAIN_ROW, east: keyof typeof MAIN_ROW): BuildingData => ({
  id: `vault-${west.toLowerCase()}${east.toLowerCase()}`,
  name: `Covered lane ${west}–${east}`,
  ...span(MAIN_ROW[west][1], MAIN_ROW[east][0], west === "F" ? F_NORTH : 0, MAIN_ROW_DEPTH),
  height: MAIN_EAVES - 0.4,
  style: { kind: "vault" },
  anchor: "south",
  joins: [`factory-${west.toLowerCase()}`, `factory-${east.toLowerCase()}`],
});

const smallBlock = (id: string, name: string, placement: Placement, height = 4.5): BuildingData => ({
  id,
  name,
  ...placement,
  height,
  style: { kind: "hall", bays: 1, ridge: "x", cladding: "blue", roof: "lightBlue" },
});

const MEASURED: BuildingData[] = [
  // --- Main row -----------------------------------------------------------
  mainHall("F", "blue"),
  mainHall("E", "blue"),
  mainHall("D", "blue"),
  mainHall("C", "blue"),
  mainHall("B", "blue"),
  mainHall("A", "white"),
  mainVault("F", "E"),
  mainVault("E", "D"),
  mainVault("D", "C"),
  mainVault("C", "B"),
  mainVault("B", "A"),

  // --- West wing: J, a covered lane, then the two-bay Q -------------------
  {
    id: "building-j",
    name: "Building J",
    ...span(-77.3, -57.3, -21, 52),
    height: 8,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "blue", solar: "west" },
    anchor: "south",
  },
  {
    id: "vault-jq",
    name: "Covered lane J–Q",
    ...span(-57.3, -53.3, -21, 52),
    height: 7.6,
    style: { kind: "vault" },
    anchor: "south",
    joins: ["building-j", "building-q"],
  },
  {
    id: "building-q",
    name: "Building Q",
    ...span(-53.3, -5.5, -21, 52),
    height: 8,
    style: { kind: "hall", bays: 2, ridge: "z", cladding: "blue", roof: "blue", solar: "west" },
    anchor: "south",
  },

  // --- North of the main row ---------------------------------------------
  {
    id: "building-z",
    name: "Building Z",
    ...span(-4.5, 35.7, -14, 11),
    height: 7,
    style: { kind: "hall", bays: 1, ridge: "x", cladding: "blue", roof: "blue" },
  },
  smallBlock("building-1", "Building 1", span(44, 58, -13, -1.5), 5),
  smallBlock("building-2", "Building 2", span(61, 74, -9.5, -1.5), 5),
  {
    id: "panel-room",
    name: "Panel Room & Utilities",
    ...span(128, 230, -13, -2),
    height: 5.5,
    style: { kind: "hall", bays: 1, ridge: "x", cladding: "blue", roof: "lightBlue" },
  },

  // --- North-west cluster --------------------------------------------------
  {
    id: "building-p",
    name: "Building P",
    position: [-5.4, -46.5],
    size: [38.6, 43],
    rotation: 0.1,
    height: 7,
    style: { kind: "hall", bays: 2, ridge: "z", cladding: "blue", roof: "blue", solar: "both" },
  },
  {
    id: "building-l1",
    name: "Building L1",
    position: [39.6, -50.3],
    size: [49, 12],
    rotation: 0.19,
    height: 6,
    style: { kind: "hall", bays: 1, ridge: "x", cladding: "blue", roof: "lightBlue", solar: "north" },
  },
  {
    id: "building-l2",
    name: "Building L2",
    position: [47, -32.5],
    size: [35, 15],
    rotation: 0.15,
    height: 6,
    style: { kind: "hall", bays: 1, ridge: "x", cladding: "blue", roof: "blue" },
  },
  smallBlock("store-north", "North Store", { position: [52.3, -70], size: [16.7, 10], rotation: 0.19 }, 5),

  // --- Production H and I, with the stores along their north road ---------
  {
    id: "production-h",
    name: "Production H",
    ...inFrame(HI_FRAME, 0, 54, -90, 0),
    height: MAIN_EAVES,
    style: { kind: "hall", bays: 3, ridge: "z", cladding: "blue", roof: "blue" },
    anchor: "south",
  },
  {
    id: "vault-hi",
    name: "Covered lane H–I",
    ...inFrame(HI_FRAME, 54, 60, -90, 0),
    height: MAIN_EAVES - 0.4,
    style: { kind: "vault" },
    anchor: "south",
    joins: ["production-h", "production-i"],
  },
  {
    id: "production-i",
    name: "Production I",
    ...inFrame(HI_FRAME, 60, 89.3, -99, 0),
    height: MAIN_EAVES,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "blue" },
    anchor: "south",
  },
  ...[2, 20, 38, 56, 74].map((u, index) =>
    smallBlock(`north-store-${index + 1}`, `North Store ${index + 1}`, inFrame(HI_FRAME, u, u + 14, -110, -102)),
  ),

  // --- East side ------------------------------------------------------------
  smallBlock("building-7", "Building 7", span(239.8, 246, 4, 12), 4),
  smallBlock("building-8", "Building 8", span(239.8, 246, 21, 31), 4),
  {
    id: "east-annex",
    name: "East Annex",
    ...span(239.8, 245.5, 76, 118),
    height: 5,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "lightBlue" },
  },

  // --- South row, west to east ---------------------------------------------
  {
    id: "building-y",
    name: "Building Y",
    ...span(1.7, 24.7, 104.7, 117),
    height: 6,
    style: { kind: "hall", bays: 1, ridge: "x", cladding: "blue", roof: "blue" },
  },
  {
    id: "machine-store",
    name: "Gudang Mesin (X)",
    ...span(6.9, 30.8, 120.3, 173.3),
    height: 8,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "blue" },
    anchor: "north",
  },
  smallBlock("building-13", "Building 13", span(31.5, 38, 120.5, 131), 4),
  {
    id: "mabes",
    name: "Mabes (W)",
    ...span(6.7, 26.7, 175.5, 197.3),
    height: 7,
    style: { kind: "office", storeys: 2, roof: "hip", roofColor: "grey" },
  },
  {
    id: "water-treatment",
    name: "Water Treatment (V)",
    ...span(33, 45, 180.7, 196.3),
    height: 3,
    style: { kind: "treatment" },
  },
  {
    id: "wip-laminating",
    name: "WIP / Setting & Laminating (T, U)",
    ...span(47, 84, 118.8, 195.3),
    height: MAIN_EAVES,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "blue", solar: "both" },
    anchor: "north",
  },
  // Gudang Material (S) stands 6 m west of where it was measured, to widen
  // the drive between it and Ruang Teknisi (N) for the side gate and the
  // monument; the links still fill the gap between it and T/U.
  smallBlock("link-tu-s-1", "Link T/U–S", span(80.85, 85.21, 147, 151), 5.5),
  smallBlock("link-tu-s-2", "Link T/U–S", span(80.85, 85.21, 162, 166), 5.5),
  {
    id: "material-store",
    name: "Gudang Material (S)",
    ...span(82, 119.7, 118.8, 196.3),
    height: MAIN_EAVES,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "blue", solar: "both" },
    anchor: "north",
  },
  {
    id: "technical-room",
    name: "Ruang Teknisi (N)",
    ...span(133, 151.7, 118.8, 196.3),
    height: 7,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "blue" },
    anchor: "north",
  },
  {
    id: "gatehouse",
    name: "Gatehouse",
    ...span(134, 151, 199.5, 208.3),
    height: 3.8,
    style: { kind: "office", storeys: 1, roof: "flat", roofColor: "grey", rooflight: true },
  },
  {
    id: "gate-canopy",
    name: "Gate Canopy",
    ...span(151.7, 160, 177.7, 208.3),
    height: 3.4,
    style: { kind: "canopy" },
  },
  {
    id: "canteen",
    name: "Kantin (M)",
    ...span(169.3, 221.3, 119.3, 152.7),
    height: 6,
    style: { kind: "hall", bays: 1, ridge: "x", cladding: "blue", roof: "blue", solar: "grid" },
    anchor: "north",
  },
  {
    id: "main-office",
    name: "Main Office (R)",
    ...span(168.5, 217.3, 170.3, 193.5),
    height: 11,
    style: { kind: "office", storeys: 3, roof: "hip", roofColor: "navy" },
    anchor: "south",
  },
  {
    id: "east-hall",
    name: "East Hall",
    ...span(238.7, 253.3, 128, 180.7),
    height: 6,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "blue" },
  },
  {
    id: "courtyard-office",
    name: "Courtyard Office",
    ...span(234.5, 251.5, 182, 208.5),
    height: 7,
    style: { kind: "courtyard", storeys: 2, courts: 2, roofColor: "navy" },
  },
];

// The anchor point of a building, in its own frame (u, v from the centre).
function anchorOffset(building: BuildingData): number {
  if (building.anchor === "north") return -building.size[1] / 2;
  if (building.anchor === "south") return building.size[1] / 2;
  return 0;
}

// Moves a building's anchor point apart by LAYOUT_SPREAD, keeping its size.
function spreadBuilding(building: BuildingData): BuildingData {
  const v = anchorOffset(building);
  const rotation = building.rotation ?? 0;
  const [ax, az] = [building.position[0] + v * Math.sin(rotation), building.position[1] + v * Math.cos(rotation)];
  const [sx, sz] = spread(ax, az);
  return { ...building, position: [sx - v * Math.sin(rotation), sz - v * Math.cos(rotation)] };
}

// Refits a covered lane to the gap between the two buildings it joins,
// measured across the lane in its own frame.
function refitLane(lane: BuildingData, byId: Map<string, BuildingData>): BuildingData {
  if (!lane.joins) return lane;
  const [west, east] = lane.joins.map((id) => byId.get(id));
  if (!west || !east) return lane;
  const rotation = lane.rotation ?? 0;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  // Distance along the lane's u axis from the lane's centre.
  const along = (b: BuildingData) => (b.position[0] - lane.position[0]) * cos - (b.position[1] - lane.position[1]) * sin;
  const from = along(west) + west.size[0] / 2;
  const to = along(east) - east.size[0] / 2;
  const mid = (from + to) / 2;
  return {
    ...lane,
    position: [lane.position[0] + mid * cos, lane.position[1] - mid * sin],
    size: [to - from, lane.size[1]],
  };
}

const spreadOut = MEASURED.map(spreadBuilding);
const byId = new Map(spreadOut.map((building) => [building.id, building]));

export const BUILDINGS: BuildingData[] = spreadOut.map((building) => refitLane(building, byId));

// Rise of a pitched roof over one bay of the given width: about 15°, which
// matches the drone photo for both the wide main halls and the small sheds.
export function gableRise(bayWidth: number): number {
  return Math.min(bayWidth * 0.15, 6.5);
}

// Height of the highest point of the building, used to keep the camera out.
export function totalHeight(building: BuildingData): number {
  const { style, size, height } = building;
  if (style.kind === "hall") {
    const across = style.ridge === "z" ? size[0] : size[1];
    return height + gableRise(across / style.bays) + 1.6;
  }
  if (style.kind === "office") return height + (style.roof === "hip" ? 3.6 : 0.8);
  if (style.kind === "courtyard") return height + 1;
  if (style.kind === "vault") return height + size[0] * 0.45;
  if (style.kind === "canopy") return height + 0.4;
  return height + 0.5;
}

// Buildings that can be walked under (covered lanes), so they neither block
// the visitor nor push the camera away.
export function isWalkThrough(building: BuildingData): boolean {
  return building.style.kind === "vault" || building.style.kind === "canopy";
}
