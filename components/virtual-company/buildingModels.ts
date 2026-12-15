import {
  gableRise,
  parkingRise,
  type BuildingData,
  type HallFacade,
  type RoofColor,
  type SolarLayout,
} from "@/lib/virtual-company/buildings";
import { GROUND_SHADE_WIDTH, SIGN_A_CENTER, SIGN_A_LEFT } from "./campusMaterials";
import { ModelBuilder, type ModelPart, type Vec3 } from "./meshBuilder";

// Exterior models for each kind of building. Each function adds faces
// to a ModelBuilder in the building's own frame: origin at the centre of the
// footprint on the ground, north -z, south +z.

const PLINTH = 0.9;

// Soft shading on the ground around the base of a building.
function groundShade(m: ModelBuilder, halfW: number, halfD: number) {
  const y = 0.04;
  const w = GROUND_SHADE_WIDTH;
  m.polygon("groundShade", [[-halfW, y, halfD + w], [halfW, y, halfD + w], [halfW, y, halfD], [-halfW, y, halfD]]);
  m.polygon("groundShade", [[halfW, y, -halfD - w], [-halfW, y, -halfD - w], [-halfW, y, -halfD], [halfW, y, -halfD]]);
  m.polygon("groundShade", [[halfW + w, y, halfD], [halfW + w, y, -halfD], [halfW, y, -halfD], [halfW, y, halfD]]);
  m.polygon("groundShade", [[-halfW - w, y, -halfD], [-halfW - w, y, halfD], [-halfW, y, halfD], [-halfW, y, -halfD]]);
}

// A door or shutter set into a wall facing south (+z) or north (-z):
// the leaf itself, a frame around it and a threshold slab.
function wallOpening(
  m: ModelBuilder,
  leaf: string,
  x: number,
  width: number,
  height: number,
  wallZ: number,
  facing: 1 | -1,
) {
  // The plinth stands 9 cm proud of the wall, so openings sit in front of it.
  const z = wallZ + facing * 0.12;
  const face = facing === 1 ? "south" : "north";
  m[face](leaf, x - width / 2, x + width / 2, 0.06, height, z);
  const frameZ = wallZ + facing * 0.15;
  m.box("trimBlue", [x - width / 2 - 0.1, height / 2, frameZ], [0.2, height + 0.2, 0.18]);
  m.box("trimBlue", [x + width / 2 + 0.1, height / 2, frameZ], [0.2, height + 0.2, 0.18]);
  m.box("trimBlue", [x, height + 0.1, frameZ], [width + 0.4, 0.2, 0.18]);
  m.box("concrete", [x, 0.03, wallZ + facing * 0.9], [width + 1.2, 0.06, 1.8]);
}

// Sloping sheet canopy over an opening, on two brackets.
function doorCanopy(m: ModelBuilder, roof: string, x: number, width: number, y: number, wallZ: number, facing: 1 | -1) {
  const reach = 2.2;
  const outerZ = wallZ + facing * reach;
  const x0 = x - width / 2;
  const x1 = x + width / 2;
  const sheet: Vec3[] =
    facing === 1
      ? [[x0, y - 0.45, outerZ], [x1, y - 0.45, outerZ], [x1, y, wallZ], [x0, y, wallZ]]
      : [[x1, y - 0.45, outerZ], [x0, y - 0.45, outerZ], [x0, y, wallZ], [x1, y, wallZ]];
  m.polygon(roof, sheet);
  for (const bracketX of [x0 + 0.15, x1 - 0.15]) {
    m.box("steel", [bracketX, y - 0.36, wallZ + (facing * reach) / 2], [0.1, 0.1, reach]);
  }
  m.box("trimBlue", [x, y - 0.5, outerZ], [width, 0.16, 0.1]);
}

interface HallOptions {
  width: number;
  depth: number;
  height: number;
  bays: number;
  cladding: string;
  roof: string;
  glazed: boolean;
  // Leave the south gable end plain (something is built against it).
  plainSouth: boolean;
  // Roof slopes carrying solar panels, in the hall's own frame.
  solar?: "east" | "west" | "both" | "grid";
  // Open-sided hall: only a low wall round the edge, posts up to the roof.
  open?: boolean;
}

// Share of the eave height an open hall's low wall stands to.
const OPEN_WALL = 0.3;
// Width of the gaps left in an open hall's low wall to walk through.
const OPEN_GAP = 2.4;

// Low wall along one edge of an open hall, from a to b along x (z fixed) or
// along z (x fixed), with a white coping and a gap in the middle.
function lowWall(m: ModelBuilder, material: string, along: "x" | "z", fixed: number, a: number, b: number, top: number) {
  const t = 0.22;
  const mid = (a + b) / 2;
  for (const [s0, s1] of [
    [a, mid - OPEN_GAP / 2],
    [mid + OPEN_GAP / 2, b],
  ]) {
    const centre = (s0 + s1) / 2;
    const length = s1 - s0;
    if (along === "x") {
      m.box(material, [centre, top / 2, fixed], [length, top, t]);
      m.box("white", [centre, top + 0.04, fixed], [length + 0.04, 0.08, t + 0.08]);
    } else {
      m.box(material, [fixed, top / 2, centre], [t, top, length]);
      m.box("white", [fixed, top + 0.04, centre], [t + 0.08, 0.08, length + 0.04]);
    }
  }
}

// Canteen tables with a bench either side, in rows across the floor.
function canteenTables(m: ModelBuilder, halfW: number, halfD: number) {
  const pitchX = 3.6;
  const pitchZ = 3.2;
  const cols = Math.floor((halfW * 2 - 4) / pitchX);
  const rows = Math.floor((halfD * 2 - 4) / pitchZ);
  for (let i = 0; i < cols; i++) {
    const x = -((cols - 1) * pitchX) / 2 + i * pitchX;
    for (let j = 0; j < rows; j++) {
      const z = -((rows - 1) * pitchZ) / 2 + j * pitchZ;
      m.box("white", [x, 0.74, z], [2.2, 0.06, 0.8], true);
      m.box("steel", [x, 0.36, z], [1.6, 0.72, 0.08]);
      for (const side of [1, -1]) m.box("trimBlue", [x, 0.43, z + side * 0.7], [2.2, 0.06, 0.32], true);
    }
  }
}

// Solar arrays on one roof slope of a bay. `side` is +1 for the east slope,
// -1 for the west. Panels sit 12 cm proud of the sheet, in strips running
// along the ridge with walkways between them, or in separate blocks.
function addSolar(
  m: ModelBuilder,
  mid: number,
  side: 1 | -1,
  halfBay: number,
  ridge: number,
  slope: number,
  halfD: number,
  blocks: boolean,
) {
  const lift = 0.12;
  const from = Math.max(halfBay * 0.12, 1.4);
  const to = halfBay * 0.9;
  const across = to - from;
  // Strips across the slope, about 6 m each with a 0.8 m walkway.
  const strips = Math.max(1, Math.round(across / 6.5));
  const stripWidth = (across - (strips - 1) * 0.8) / strips;
  // Along the ridge: long runs broken every 20 m, or 6 m blocks.
  const runLength = blocks ? 6 : 20;
  const runGap = blocks ? 2.5 : 1;
  const usable = halfD * 2 - 3;
  const runs = Math.max(1, Math.round((usable + runGap) / (runLength + runGap)));
  const length = (usable - (runs - 1) * runGap) / runs;

  for (let strip = 0; strip < strips; strip++) {
    const d0 = from + strip * (stripWidth + 0.8);
    const d1 = d0 + stripWidth;
    const highX = mid + side * d0;
    const lowX = mid + side * d1;
    const highY = ridge - slope * d0 + lift;
    const lowY = ridge - slope * d1 + lift;
    for (let run = 0; run < runs; run++) {
      const z0 = -halfD + 1.5 + run * (length + runGap);
      const z1 = z0 + length;
      m.polygon(
        "solar",
        side === 1
          ? [[lowX, lowY, z1], [lowX, lowY, z0], [highX, highY, z0], [highX, highY, z1]]
          : [[lowX, lowY, z0], [lowX, lowY, z1], [highX, highY, z1], [highX, highY, z0]],
      );
    }
  }
}

// Deep royal-blue boxed awning canopy with a sloped sky-blue sheet top,
// vertical royal-blue fascia, closed side cheeks and a dark underside soffit.
function photoCanopy(
  m: ModelBuilder,
  roof: string,
  x: number,
  width: number,
  wallTopY: number,
  frontY: number,
  fasciaBottomY: number,
  wallZ: number,
  facing: 1 | -1,
  reach = 2.3,
) {
  const x0 = x - width / 2;
  const x1 = x + width / 2;
  const outerZ = wallZ + facing * reach;
  const southZ = Math.max(wallZ, outerZ);
  const northZ = Math.min(wallZ, outerZ);
  const southTopY = facing === 1 ? frontY : wallTopY;
  const northTopY = facing === 1 ? wallTopY : frontY;

  // Sloped corrugated roof sheet on top.
  const sheet: Vec3[] =
    facing === 1
      ? [[x0, frontY, outerZ], [x1, frontY, outerZ], [x1, wallTopY, wallZ], [x0, wallTopY, wallZ]]
      : [[x1, frontY, outerZ], [x0, frontY, outerZ], [x0, wallTopY, wallZ], [x1, wallTopY, wallZ]];
  m.polygon(roof, sheet);

  // Thick royal-blue front fascia lip.
  const fasciaHeight = Math.max(0.18, frontY - fasciaBottomY);
  m.box("royalBlue", [x, fasciaBottomY + fasciaHeight / 2, outerZ - facing * 0.05], [width + 0.04, fasciaHeight, 0.12], true);

  // Closed royal-blue side cheeks (east and west).
  m.polygon("royalBlue", [
    [x1, fasciaBottomY, southZ],
    [x1, fasciaBottomY, northZ],
    [x1, northTopY, northZ],
    [x1, southTopY, southZ],
  ]);
  m.polygon("royalBlue", [
    [x0, fasciaBottomY, northZ],
    [x0, fasciaBottomY, southZ],
    [x0, southTopY, southZ],
    [x0, northTopY, northZ],
  ]);

  // Dark shaded soffit closing the underside.
  m.bottom("recessDark", x0, x1, northZ, southZ, fasciaBottomY + 0.02);
}

// Recessed dark doorway portal cut cleanly through a gable wall: white jambs,
// shaded interior walls, concrete threshold and deep dark vestibule back.
function recessedPortal(
  m: ModelBuilder,
  cx: number,
  doorW: number,
  doorH: number,
  wallZ: number,
  facing: 1 | -1,
) {
  const d0 = cx - doorW / 2;
  const d1 = cx + doorW / 2;
  const recessD = 2.4;
  const backZ = wallZ - facing * recessD;
  const zMin = Math.min(wallZ, backZ);
  const zMax = Math.max(wallZ, backZ);

  // Interior back wall, side reveals, ceiling and floor threshold.
  const face = facing === 1 ? "south" : "north";
  m[face]("recessDark", d0, d1, 0.04, doorH, backZ);
  m.east("recessWall", zMin, zMax, 0.04, doorH, d0);
  m.west("recessWall", zMin, zMax, 0.04, doorH, d1);
  m.bottom("recessDark", d0, d1, zMin, zMax, doorH);
  const floorZ0 = facing === 1 ? backZ : wallZ - 0.6;
  const floorZ1 = facing === 1 ? wallZ + 0.6 : backZ;
  m.top("concrete", d0, d1, floorZ0, floorZ1, 0.04);

  // Crisp white vertical jamb trims and header framing the opening.
  const frameZ = wallZ + facing * 0.06;
  m.box("white", [d0 - 0.1, doorH / 2, frameZ], [0.2, doorH, 0.14]);
  m.box("white", [d1 + 0.1, doorH / 2, frameZ], [0.2, doorH, 0.14]);
  m.box("white", [cx, doorH + 0.09, frameZ], [doorW + 0.4, 0.18, 0.14]);
}

// Recessed dark doorway portal cut cleanly through a long side wall (east +x
// or west -x): white jambs, shaded interior reveals, concrete threshold and
// deep dark vestibule back.
function recessedSidePortal(
  m: ModelBuilder,
  cz: number,
  doorW: number,
  doorH: number,
  wallX: number,
  side: 1 | -1,
) {
  const d0 = cz - doorW / 2;
  const d1 = cz + doorW / 2;
  const recessD = 2.6;
  const backX = wallX - side * recessD;
  const xMin = Math.min(wallX, backX);
  const xMax = Math.max(wallX, backX);

  const face = side === 1 ? "east" : "west";
  m[face]("recessDark", d0, d1, 0.04, doorH, backX);
  m.south("recessWall", xMin, xMax, 0.04, doorH, d0);
  m.north("recessWall", xMin, xMax, 0.04, doorH, d1);
  m.bottom("recessDark", xMin, xMax, d0, d1, doorH);
  const floorX0 = side === 1 ? backX : wallX - 0.6;
  const floorX1 = side === 1 ? wallX + 0.6 : backX;
  m.top("concrete", floorX0, floorX1, d0, d1, 0.04);

  const frameX = wallX + side * 0.06;
  m.box("white", [frameX, doorH / 2, d0 - 0.11], [0.14, doorH, 0.22]);
  m.box("white", [frameX, doorH / 2, d1 + 0.11], [0.14, doorH, 0.22]);
  m.box("white", [frameX, doorH + 0.1, cz], [0.14, 0.2, doorW + 0.44]);
}

// Photo-matched front-row factory hall (Buildings C, B and A): clean white
// corrugated cladding over a vibrant royal-blue dado, bright sky-blue roof,
// prominent full-length ridge monitor, royal-blue barge boards and corner
// trims, and either dual recessed portals (C, A) or a wide central royal-blue
// sliding gate (B).
function addPhotoHall(
  m: ModelBuilder,
  width: number,
  depth: number,
  height: number,
  roof: string,
  facade: HallFacade,
) {
  const halfW = width / 2;
  const halfD = depth / 2;
  const rise = gableRise(width);
  const slope = rise / halfW;
  const ridge = height + rise;
  const dadoH = 1.65;
  const eaveOverhang = 0.55;
  const gableOverhang = 1.1;
  const roofSouth = halfD + gableOverhang;
  const roofNorth = -halfD - gableOverhang;

  // Long side walls: royal-blue lower dado, white corrugated cladding and
  // 2 wide open recessed doorways along each side.
  const sideDoorW = 11.0;
  const sideDoorH = 4.8;
  const sideDoorZs = [-depth * 0.2, depth * 0.2] as const;
  const [sz0, sz1] = [sideDoorZs[0] - sideDoorW / 2, sideDoorZs[0] + sideDoorW / 2];
  const [sz2, sz3] = [sideDoorZs[1] - sideDoorW / 2, sideDoorZs[1] + sideDoorW / 2];

  for (const side of [1, -1] as const) {
    const x = side * halfW;
    const face = side === 1 ? "east" : "west";
    const out = (d: number) => x + side * d;

    const sideWallSegment = (z0: number, z1: number) => {
      if (z1 - z0 <= 0.02) return;
      m[face]("royalBlue", z0, z1, 0, dadoH, out(0.04));
      m.top("royalBlue", side === 1 ? x : x - 0.04, side === 1 ? x + 0.04 : x, z0, z1, dadoH);
      m[face]("cladWhite", z0, z1, dadoH, height, x);
    };

    sideWallSegment(-halfD, sz0);
    sideWallSegment(sz1, sz2);
    sideWallSegment(sz3, halfD);
    m[face]("cladWhite", sz0, sz1, sideDoorH, height, x);
    m[face]("cladWhite", sz2, sz3, sideDoorH, height, x);

    for (const cz of sideDoorZs) {
      recessedSidePortal(m, cz, sideDoorW, sideDoorH, x, side);
    }

    // Royal-blue eave gutter and portal frame columns along the side lane,
    // kept clear of the two large side doorways.
    m.box(
      "royalBlue",
      [out(eaveOverhang - 0.1), height - slope * eaveOverhang - 0.15, 0],
      [0.32, 0.24, depth + gableOverhang * 2],
      true,
    );
    const frames = Math.max(4, Math.round(depth / 7.5));
    for (let i = 0; i <= frames; i++) {
      const z = -halfD + 0.5 + ((depth - 1) * i) / frames;
      if (sideDoorZs.some((cz) => Math.abs(z - cz) < sideDoorW / 2 + 0.45)) continue;
      m.box("royalBlue", [out(0.1), dadoH / 2, z], [0.18, dadoH, 0.18]);
      m.box("white", [out(0.08), (height + dadoH) / 2, z], [0.16, height - dadoH, 0.16]);
    }
  }

  // Main pitched roof slopes (clean continuous sky-blue metal sheet).
  const westX = -halfW - eaveOverhang;
  const eastX = halfW + eaveOverhang;
  const eaveY = height - slope * eaveOverhang;
  m.polygon(roof, [[eastX, eaveY, roofSouth], [eastX, eaveY, roofNorth], [0, ridge, roofNorth], [0, ridge, roofSouth]]);
  m.polygon(roof, [[westX, eaveY, roofNorth], [westX, eaveY, roofSouth], [0, ridge, roofSouth], [0, ridge, roofNorth]]);

  // Bold royal-blue barge boards along both gable roof edges.
  const board = 0.48;
  m.polygon("royalBlue", [[westX, eaveY - board, roofSouth], [0, ridge - board, roofSouth], [0, ridge, roofSouth], [westX, eaveY, roofSouth]]);
  m.polygon("royalBlue", [[0, ridge - board, roofSouth], [eastX, eaveY - board, roofSouth], [eastX, eaveY, roofSouth], [0, ridge, roofSouth]]);
  m.polygon("royalBlue", [[0, ridge - board, roofNorth], [westX, eaveY - board, roofNorth], [westX, eaveY, roofNorth], [0, ridge, roofNorth]]);
  m.polygon("royalBlue", [[eastX, eaveY - board, roofNorth], [0, ridge - board, roofNorth], [0, ridge, roofNorth], [eastX, eaveY, roofNorth]]);

  // Prominent full-length ridge monitor (ventilator) with overhanging pitched
  // roof and royal-blue front/back barge boards.
  const ventHalf = Math.min(2.5, width * 0.078);
  const ventSouth = halfD - 0.35;
  const ventNorth = -halfD + 0.35;
  const ventBase = ridge - slope * ventHalf;
  const ventEave = ventBase + 1.4;
  const ventOverhang = 0.85;
  const ventRoofEaveY = ventEave - 0.24;
  const ventRidge = ventEave + 0.92;
  const ventRoofSouth = ventSouth + 0.55;
  const ventRoofNorth = ventNorth - 0.55;
  const vEastX = ventHalf + ventOverhang;
  const vWestX = -ventHalf - ventOverhang;
  const vBoard = 0.26;

  m.east("louvre", ventNorth, ventSouth, ventBase, ventEave, ventHalf);
  m.west("louvre", ventNorth, ventSouth, ventBase, ventEave, -ventHalf);
  m.polygon(roof, [[vEastX, ventRoofEaveY, ventRoofSouth], [vEastX, ventRoofEaveY, ventRoofNorth], [0, ventRidge, ventRoofNorth], [0, ventRidge, ventRoofSouth]]);
  m.polygon(roof, [[vWestX, ventRoofEaveY, ventRoofNorth], [vWestX, ventRoofEaveY, ventRoofSouth], [0, ventRidge, ventRoofSouth], [0, ventRidge, ventRoofNorth]]);
  // Closed royal-blue monitor ends and barge boards.
  m.polygon("royalBlue", [[-ventHalf, ventBase, ventSouth], [ventHalf, ventBase, ventSouth], [ventHalf, ventEave, ventSouth], [0, ventRidge, ventSouth], [-ventHalf, ventEave, ventSouth]]);
  m.polygon("royalBlue", [[ventHalf, ventBase, ventNorth], [-ventHalf, ventBase, ventNorth], [-ventHalf, ventEave, ventNorth], [0, ventRidge, ventNorth], [ventHalf, ventEave, ventNorth]]);
  m.polygon("royalBlue", [[vWestX, ventRoofEaveY - vBoard, ventRoofSouth], [0, ventRidge - vBoard, ventRoofSouth], [0, ventRidge, ventRoofSouth], [vWestX, ventRoofEaveY, ventRoofSouth]]);
  m.polygon("royalBlue", [[0, ventRidge - vBoard, ventRoofSouth], [vEastX, ventRoofEaveY - vBoard, ventRoofSouth], [vEastX, ventRoofEaveY, ventRoofSouth], [0, ventRidge, ventRoofSouth]]);
  m.polygon("royalBlue", [[0, ventRidge - vBoard, ventRoofNorth], [vWestX, ventRoofEaveY - vBoard, ventRoofNorth], [vWestX, ventRoofEaveY, ventRoofNorth], [0, ventRidge, ventRoofNorth]]);
  m.polygon("royalBlue", [[vEastX, ventRoofEaveY - vBoard, ventRoofNorth], [0, ventRidge - vBoard, ventRoofNorth], [0, ventRidge, ventRoofNorth], [vEastX, ventRoofEaveY, ventRoofNorth]]);
  m.box("royalBlue", [0, ventRidge + 0.04, 0], [0.28, 0.1, ventRoofSouth - ventRoofNorth]);

  // Gable ends: front (+z) and back (-z).
  const solidWallSegment = (x0: number, x1: number, wallZ: number, facing: 1 | -1) => {
    if (x1 - x0 <= 0.02) return;
    const face = facing === 1 ? "south" : "north";
    const dadoZ = wallZ + facing * 0.04;
    m[face]("royalBlue", x0, x1, 0, dadoH, dadoZ);
    m.top("royalBlue", x0, x1, Math.min(wallZ, dadoZ), Math.max(wallZ, dadoZ), dadoH);
    m[face]("cladWhite", x0, x1, dadoH, height, wallZ);
  };

  for (const facing of [1, -1] as const) {
    const wallZ = facing * halfD;
    const face = facing === 1 ? "south" : "north";

    // Clean white upper gable triangle.
    m.polygon(
      "cladWhite",
      facing === 1
        ? [[-halfW, height, wallZ], [halfW, height, wallZ], [0, ridge, wallZ]]
        : [[halfW, height, wallZ], [-halfW, height, wallZ], [0, ridge, wallZ]],
    );

    // Royal-blue vertical corner trims at both outer corners.
    for (const cx of [-halfW + 0.12, halfW - 0.12]) {
      m.box("royalBlue", [cx, height / 2, wallZ + facing * 0.06], [0.24, height, 0.14]);
    }

    // Back (north) gable end: 1 wide centered open doorway with a canopy.
    if (facing === -1) {
      const backDoorW = Math.min(12.5, width * 0.4);
      const backDoorH = 4.8;
      const b0 = -backDoorW / 2;
      const b1 = backDoorW / 2;
      solidWallSegment(-halfW, b0, wallZ, facing);
      solidWallSegment(b1, halfW, wallZ, facing);
      m.north("cladWhite", b0, b1, backDoorH, height, wallZ);
      recessedPortal(m, 0, backDoorW, backDoorH, wallZ, facing);
      photoCanopy(m, roof, 0, backDoorW + 2.8, 5.85, 5.2, 4.83, wallZ, facing, 2.3);
      continue;
    }

    if (facade === "wideGate") {
      // Building B: wide central royal-blue multi-panel sliding gate under a
      // single extra-wide continuous awning canopy.
      const gateW = width * 0.62;
      const gateH = 3.85;
      const g0 = -gateW / 2;
      const g1 = gateW / 2;
      solidWallSegment(-halfW, g0, wallZ, facing);
      solidWallSegment(g1, halfW, wallZ, facing);
      m[face]("cladWhite", g0, g1, gateH, height, wallZ);

      // Wide royal-blue corrugated gate face with subtle vertical panel seams.
      const gateZ = wallZ + facing * 0.07;
      m[face]("gatePanelBlue", g0, g1, 0.04, gateH, gateZ);
      // Thin white jamb edges separating the gate from the white wall.
      m.box("white", [g0 - 0.08, gateH / 2, gateZ], [0.16, gateH, 0.14]);
      m.box("white", [g1 + 0.08, gateH / 2, gateZ], [0.16, gateH, 0.14]);
      // Top track beam & bottom shadow lip.
      m.box("royalBlue", [0, gateH + 0.06, gateZ + facing * 0.03], [gateW + 0.36, 0.16, 0.16]);
      m.box("recessDark", [0, 0.03, gateZ + facing * 0.01], [gateW, 0.06, 0.04]);
      // Vertical panel seam lines across the wide sliding gate.
      const panels = 8;
      for (let i = 1; i < panels; i++) {
        const sx = g0 + (gateW * i) / panels;
        m.box("recessDark", [sx, gateH / 2, gateZ + facing * 0.015], [0.045, gateH - 0.08, 0.03]);
      }
      // Subtle center lock/handle fittings on the middle meeting stile.
      m.box("steel", [-0.22, 1.35, gateZ + facing * 0.04], [0.14, 0.36, 0.05]);
      m.box("steel", [0.22, 1.35, gateZ + facing * 0.04], [0.14, 0.36, 0.05]);

      photoCanopy(m, roof, 0, gateW + 3.2, 4.95, 4.25, 3.88, wallZ, facing, 2.4);
    } else {
      // Buildings C and A: two recessed dark entrance portals, each under a
      // pitched royal-blue/sky-blue awning canopy.
      const doorW = 3.6;
      const doorH = 3.65;
      const doorXs =
        facade === "portalsWithSigns" ? [-width * 0.21, width * 0.23] : [-width * 0.2, width * 0.2];
      const [leftCx, rightCx] = doorXs;
      const [l0, l1] = [leftCx - doorW / 2, leftCx + doorW / 2];
      const [r0, r1] = [rightCx - doorW / 2, rightCx + doorW / 2];

      solidWallSegment(-halfW, l0, wallZ, facing);
      solidWallSegment(l1, r0, wallZ, facing);
      solidWallSegment(r1, halfW, wallZ, facing);
      m[face]("cladWhite", l0, l1, doorH, height, wallZ);
      m[face]("cladWhite", r0, r1, doorH, height, wallZ);

      for (const cx of doorXs) {
        recessedPortal(m, cx, doorW, doorH, wallZ, facing);
        photoCanopy(m, roof, cx, 6.0, 4.7, 4.05, 3.68, wallZ, facing, 2.3);
      }

      // Building A front wall signboards: white/blue board left of Door 1 and
      // colorful multi-panel visual board centered between Door 1 and Door 2.
      if (facade === "portalsWithSigns" && facing === 1) {
        const boardBottom = 2.15;
        const leftBoardX = (-halfW + l0) / 2;
        const centerBoardX = (l1 + r0) / 2;
        const boardZ = wallZ + 0.07;

        // Left board (white & blue safety signboard).
        m.box("steel", [leftBoardX, boardBottom + SIGN_A_LEFT.height / 2, wallZ + 0.03], [SIGN_A_LEFT.width + 0.12, SIGN_A_LEFT.height + 0.12, 0.06]);
        m.south(
          "posterA1",
          leftBoardX - SIGN_A_LEFT.width / 2,
          leftBoardX + SIGN_A_LEFT.width / 2,
          boardBottom,
          boardBottom + SIGN_A_LEFT.height,
          boardZ,
        );

        // Center board (multi-panel colorful company/safety board).
        m.box("steel", [centerBoardX, boardBottom + SIGN_A_CENTER.height / 2, wallZ + 0.03], [SIGN_A_CENTER.width + 0.12, SIGN_A_CENTER.height + 0.12, 0.06]);
        m.south(
          "posterA2",
          centerBoardX - SIGN_A_CENTER.width / 2,
          centerBoardX + SIGN_A_CENTER.width / 2,
          boardBottom,
          boardBottom + SIGN_A_CENTER.height,
          boardZ,
        );
      }
    }
  }

  groundShade(m, halfW + 0.09, halfD + 0.09);
}

// Yellow walkway line painted on the ground round a building, as in the
// render.
function walkwayLine(m: ModelBuilder, halfW: number, halfD: number) {
  const y = 0.035;
  const o = 1.1;
  const t = 0.14;
  m.top("linePaint", -halfW - o - t, halfW + o + t, halfD + o, halfD + o + t, y);
  m.top("linePaint", -halfW - o - t, halfW + o + t, -halfD - o - t, -halfD - o, y);
  m.top("linePaint", halfW + o, halfW + o + t, -halfD - o, halfD + o, y);
  m.top("linePaint", -halfW - o - t, -halfW - o, -halfD - o, halfD + o, y);
}

// Steel portal-frame hall with its ridges along z and the bays side by side
// along x.
function addHall(m: ModelBuilder, o: HallOptions) {
  const { width, depth, height, bays, cladding, roof } = o;
  const halfW = width / 2;
  const halfD = depth / 2;
  const bayWidth = width / bays;
  const rise = gableRise(bayWidth);
  const slope = rise / (bayWidth / 2);
  const eaveOverhang = 0.55;
  const gableOverhang = 0.9;
  const roofSouth = halfD + gableOverhang;
  const roofNorth = -halfD - gableOverhang;

  const open = o.open ?? false;
  const postBase = open ? 0 : PLINTH;

  if (open) {
    // Floor slab and a low wall all round, with a gap in each side.
    const low = height * OPEN_WALL;
    m.box("concrete", [0, 0.06, 0], [width + 0.4, 0.12, depth + 0.4]);
    lowWall(m, cladding, "z", halfW, -halfD, halfD, low);
    lowWall(m, cladding, "z", -halfW, -halfD, halfD, low);
    lowWall(m, cladding, "x", halfD, -halfW, halfW, low);
    lowWall(m, cladding, "x", -halfD, -halfW, halfW, low);
    canteenTables(m, halfW, halfD);
  } else {
    // Plinth, standing slightly proud of the cladding.
    m.box("concrete", [0, PLINTH / 2, 0], [width + 0.18, PLINTH, depth + 0.18]);

    // Long side walls.
    m.east(cladding, -halfD, halfD, PLINTH, height, halfW);
    m.west(cladding, -halfD, halfD, PLINTH, height, -halfW);
  }

  for (const side of [1, -1] as const) {
    const x = side * halfW;
    const face = side === 1 ? "east" : "west";
    const out = (distance: number) => x + side * distance;

    if (open) {
      // Eave beam carrying the roof between the posts.
      m.box("white", [out(0.1), height - 0.2, 0], [0.22, 0.4, depth], true);
    } else {
      // Daylight band of translucent sheet under the eaves, in a frame.
      const bandTop = height - (height >= 7 ? 1.3 : 0.8);
      const bandBottom = bandTop - (height >= 7 ? 1.3 : 0.9);
      m[face]("polycarbonate", -halfD + 2.5, halfD - 2.5, bandBottom, bandTop, out(0.04));
      m.box("white", [out(0.05), bandTop + 0.05, 0], [0.1, 0.1, depth - 5]);
      m.box("white", [out(0.05), bandBottom - 0.05, 0], [0.1, 0.1, depth - 5]);
    }

    // Ground-floor glazing for staff buildings.
    if (o.glazed && !open) {
      m[face]("glass", -halfD + 2.5, halfD - 2.5, 1.1, 2.7, out(0.04));
      m.box("white", [out(0.05), 2.76, 0], [0.12, 0.12, depth - 5]);
      m.box("white", [out(0.05), 1.04, 0], [0.12, 0.12, depth - 5]);
    }

    // Gutter along the eave, with downpipes at each portal frame.
    m.box("trimBlue", [out(eaveOverhang - 0.1), height - slope * eaveOverhang - 0.16, 0], [0.3, 0.24, depth + 1.4], true);
    const frames = Math.max(2, Math.round(depth / 7.5));
    for (let i = 0; i <= frames; i++) {
      const z = -halfD + 0.4 + ((depth - 0.8) * i) / frames;
      const post = open ? 0.3 : 0.16;
      m.box("white", [out(0.1), (height + postBase) / 2, z], [post, height - postBase, post]);
      if (o.glazed && !open && i < frames) {
        const next = -halfD + 0.4 + ((depth - 0.8) * (i + 0.5)) / frames;
        m.box("white", [out(0.06), 1.9, next], [0.08, 1.6, 0.08]);
      }
    }

    // Fire exits along long halls.
    const exits = open ? 0 : Math.floor(depth / 24);
    for (let i = 0; i < exits; i++) {
      const z = -halfD + (depth * (i + 1)) / (exits + 1);
      m[face]("door", z - 0.5, z + 0.5, 0.1, 2.15, out(0.12));
      m.box("trimBlue", [out(0.13), 2.25, z], [0.14, 0.14, 1.3]);
      m.box("trimBlue", [out(0.13), 1.1, z - 0.57], [0.14, 2.2, 0.14]);
      m.box("trimBlue", [out(0.13), 1.1, z + 0.57], [0.14, 2.2, 0.14]);
      m.box("concrete", [out(0.6), 0.05, z], [1.2, 0.1, 1.6]);
      m.box("yellow", [out(0.15), 2.6, z], [0.1, 0.22, 0.5]);
    }
  }

  for (let bay = 0; bay < bays; bay++) {
    const x0 = -halfW + bayWidth * bay;
    const x1 = x0 + bayWidth;
    const mid = (x0 + x1) / 2;
    const ridge = height + rise;

    // Gable ends follow the roof line.
    if (!open) m.south(cladding, x0, x1, PLINTH, height, halfD);
    m.polygon(cladding, [[x0, height, halfD], [x1, height, halfD], [mid, ridge, halfD]]);
    if (!open) m.north(cladding, x0, x1, PLINTH, height, -halfD);
    m.polygon(cladding, [[x1, height, -halfD], [x0, height, -halfD], [mid, ridge, -halfD]]);
    if (open) {
      // Inner faces of the gable triangles and the roof, seen from under it,
      // and an eave beam along each gable end.
      m.polygon("cladWhite", [[x1, height, halfD - 0.02], [x0, height, halfD - 0.02], [mid, ridge, halfD - 0.02]]);
      m.polygon("cladWhite", [[x0, height, -halfD + 0.02], [x1, height, -halfD + 0.02], [mid, ridge, -halfD + 0.02]]);
      const under = 0.08;
      m.polygon("cladWhite", [[mid, ridge - under, halfD], [mid, ridge - under, -halfD], [x1, height - under, -halfD], [x1, height - under, halfD]]);
      m.polygon("cladWhite", [[mid, ridge - under, -halfD], [mid, ridge - under, halfD], [x0, height - under, halfD], [x0, height - under, -halfD]]);
      for (const z of [halfD, -halfD]) m.box("white", [mid, height - 0.2, z], [bayWidth, 0.4, 0.22], true);
    }

    // Roof slopes. Outer bays overhang at the eaves; inner ones meet in a valley.
    const westOverhang = bay === 0 ? eaveOverhang : 0;
    const eastOverhang = bay === bays - 1 ? eaveOverhang : 0;
    const westX = x0 - westOverhang;
    const eastX = x1 + eastOverhang;
    const westY = height - slope * westOverhang;
    const eastY = height - slope * eastOverhang;
    m.polygon(roof, [[eastX, eastY, roofSouth], [eastX, eastY, roofNorth], [mid, ridge, roofNorth], [mid, ridge, roofSouth]]);
    m.polygon(roof, [[westX, westY, roofNorth], [westX, westY, roofSouth], [mid, ridge, roofSouth], [mid, ridge, roofNorth]]);

    // Barge boards closing the roof edge at both gable ends.
    const board = 0.3;
    m.polygon("trimBlue", [[westX, westY - board, roofSouth], [mid, ridge - board, roofSouth], [mid, ridge, roofSouth], [westX, westY, roofSouth]]);
    m.polygon("trimBlue", [[mid, ridge - board, roofSouth], [eastX, eastY - board, roofSouth], [eastX, eastY, roofSouth], [mid, ridge, roofSouth]]);
    m.polygon("trimBlue", [[mid, ridge - board, roofNorth], [westX, westY - board, roofNorth], [westX, westY, roofNorth], [mid, ridge, roofNorth]]);
    m.polygon("trimBlue", [[eastX, eastY - board, roofNorth], [mid, ridge - board, roofNorth], [mid, ridge, roofNorth], [eastX, eastY, roofNorth]]);

    // Solar panels, then translucent roof sheets on the bare slopes.
    const solarOn = (side: 1 | -1) =>
      o.solar === "both" || o.solar === "grid" || (o.solar === "east" && side === 1) || (o.solar === "west" && side === -1);
    for (const side of [1, -1] as const) {
      if (solarOn(side)) addSolar(m, mid, side, bayWidth / 2, ridge, slope, halfD, o.solar === "grid");
    }
    const sheets = Math.max(1, Math.floor(depth / 14));
    for (let i = 0; i < sheets; i++) {
      const z = -halfD + (depth * (i + 0.5)) / sheets;
      for (const side of [1, -1] as const) {
        if (solarOn(side)) continue;
        const lowX = mid + side * (bayWidth / 2) * 0.82;
        const highX = mid + side * (bayWidth / 2) * 0.2;
        const lowY = ridge - slope * (bayWidth / 2) * 0.82 + 0.05;
        const highY = ridge - slope * (bayWidth / 2) * 0.2 + 0.05;
        m.polygon(
          "polycarbonate",
          side === 1
            ? [[lowX, lowY, z + 0.65], [lowX, lowY, z - 0.65], [highX, highY, z - 0.65], [highX, highY, z + 0.65]]
            : [[lowX, lowY, z - 0.65], [lowX, lowY, z + 0.65], [highX, highY, z + 0.65], [highX, highY, z - 0.65]],
        );
      }
    }

    // Ridge ventilator: a raised louvred monitor with its own small roof.
    const ventHalf = Math.min(2, Math.max(0.5, bayWidth * 0.045));
    const ventSouth = halfD - 2.5;
    const ventNorth = -halfD + 2.5;
    const ventBase = ridge - slope * ventHalf;
    const ventEave = ventBase + Math.max(0.7, ventHalf * 0.55);
    const ventRidge = ventEave + 0.35;
    m.east("louvre", ventNorth, ventSouth, ventBase, ventEave, mid + ventHalf);
    m.west("louvre", ventNorth, ventSouth, ventBase, ventEave, mid - ventHalf);
    m.polygon(roof, [[mid + ventHalf + 0.3, ventEave - 0.08, ventSouth + 0.3], [mid + ventHalf + 0.3, ventEave - 0.08, ventNorth - 0.3], [mid, ventRidge, ventNorth - 0.3], [mid, ventRidge, ventSouth + 0.3]]);
    m.polygon(roof, [[mid - ventHalf - 0.3, ventEave - 0.08, ventNorth - 0.3], [mid - ventHalf - 0.3, ventEave - 0.08, ventSouth + 0.3], [mid, ventRidge, ventSouth + 0.3], [mid, ventRidge, ventNorth - 0.3]]);
    m.polygon("trimBlue", [[mid - ventHalf, ventBase, ventSouth], [mid + ventHalf, ventBase, ventSouth], [mid + ventHalf, ventEave, ventSouth], [mid, ventRidge, ventSouth], [mid - ventHalf, ventEave, ventSouth]]);
    m.polygon("trimBlue", [[mid + ventHalf, ventBase, ventNorth], [mid - ventHalf, ventBase, ventNorth], [mid - ventHalf, ventEave, ventNorth], [mid, ventRidge, ventNorth], [mid + ventHalf, ventEave, ventNorth]]);

    // Louvred vent high in each gable.
    if (rise > 1.8) {
      const ventY = height + rise * 0.22;
      m.south("louvre", mid - 0.9, mid + 0.9, ventY, ventY + 0.9, halfD + 0.04);
      m.north("louvre", mid - 0.9, mid + 0.9, ventY, ventY + 0.9, -halfD - 0.04);
    }

    // Valley gutter between neighbouring bays.
    if (bay > 0) m.box("steel", [x0, height + 0.08, 0], [0.5, 0.16, depth + 1.2]);

    // Openings in the gable ends.
    for (const facing of [1, -1] as const) {
      if (facing === 1 && o.plainSouth) continue;
      const wallZ = facing * halfD;
      if (open) {
        // Posts along the open gable end, about every 6 m.
        const spans = Math.max(1, Math.round(bayWidth / 6));
        for (let i = 1; i < spans; i++) {
          const x = x0 + (bayWidth * i) / spans;
          m.box("white", [x, height / 2, wallZ], [0.3, height, 0.3]);
        }
        continue;
      }
      if (o.glazed) {
        // Glass entrance doors with a canopy.
        wallOpening(m, "glass", mid, 2.6, 2.5, wallZ, facing);
        doorCanopy(m, roof, mid, 4.6, 3.3, wallZ, facing);
        continue;
      }
      // Roller shutter on the front; on the back only where the hall is
      // long enough to be loaded from both ends.
      const shutterWidth = Math.min(5, bayWidth * 0.3);
      const shutterHeight = Math.min(5, height * 0.58);
      const hasShutter = bayWidth >= 9 && (facing === 1 || (depth >= 45 && bay % 2 === 0));
      const doorX = hasShutter ? mid + shutterWidth / 2 + 2 : mid;
      if (hasShutter) {
        wallOpening(m, "shutter", mid, shutterWidth, shutterHeight, wallZ, facing);
        doorCanopy(m, roof, mid, shutterWidth + 1.8, shutterHeight + 1.1, wallZ, facing);
        // Loading apron and guard posts.
        m.box("concrete", [mid, 0.04, wallZ + facing * 2.6], [shutterWidth + 3, 0.08, 5.2]);
        for (const postX of [mid - shutterWidth / 2 - 0.5, mid + shutterWidth / 2 + 0.5]) {
          m.box("yellow", [postX, 0.55, wallZ + facing * 0.9], [0.2, 1.1, 0.2]);
        }
      }
      // Personnel door with a lamp over it.
      wallOpening(m, "door", doorX, 0.95, 2.15, wallZ, facing);
      m.box("yellow", [doorX, 2.65, wallZ + facing * 0.16], [0.5, 0.2, 0.12]);

      // White pilasters up the gable wall about every 4.5 m, with a small
      // window between each pair, kept clear of the openings.
      const clear = (x: number, halfWidth: number) =>
        (!hasShutter || Math.abs(x - mid) > shutterWidth / 2 + 0.4 + halfWidth) && Math.abs(x - doorX) > 0.9 + halfWidth;
      const panels = Math.max(2, Math.round(bayWidth / 4.5));
      const pitch = bayWidth / panels;
      for (let i = 1; i < panels; i++) {
        const x = x0 + i * pitch;
        if (clear(x, 0.16)) {
          m.box("white", [x, (height + PLINTH) / 2, wallZ + facing * 0.08], [0.32, height - PLINTH, 0.14]);
        }
      }
      if (height >= 5) {
        for (let i = 0; i < panels; i++) {
          const x = x0 + (i + 0.5) * pitch;
          if (pitch < 2.2 || !clear(x, 0.7)) continue;
          const face = facing === 1 ? "south" : "north";
          m[face]("glass", x - 0.6, x + 0.6, 2.3, 3.1, wallZ + facing * 0.06);
          m.box("white", [x, 2.25, wallZ + facing * 0.1], [1.4, 0.1, 0.16]);
        }
      }
    }
  }

  groundShade(m, halfW + 0.09, halfD + 0.09);
  walkwayLine(m, halfW, halfD);
}

interface BlockOptions {
  width: number;
  depth: number;
  height: number;
  storeys: number;
  roof: "hip" | "flat";
  wall: string;
  // Main entrance with a canopy: on the south side (1), the north side (-1)
  // or none (0).
  entrance: 1 | -1 | 0;
  // Hipped roof covering, and the cap of a flat roof.
  roofMaterial?: string;
  flatTop?: string;
  // Pale roof-light panel in the middle of a flat roof.
  rooflight?: boolean;
  // Hipped roof stopping round a barrel-vaulted skylight.
  skylight?: boolean;
}

// Office block: rendered walls with a ribbon window on every floor.
function addBlock(m: ModelBuilder, o: BlockOptions) {
  const { width, depth, height, storeys, wall } = o;
  const halfW = width / 2;
  const halfD = depth / 2;
  const storeyHeight = height / storeys;
  const pier = Math.min(0.8, width * 0.06);

  m.box("concrete", [0, 0.2, 0], [width + 0.2, 0.4, depth + 0.2]);

  const sides = [
    { face: "south", from: -halfW, to: halfW, at: halfD, sign: 1 },
    { face: "north", from: -halfW, to: halfW, at: -halfD, sign: -1 },
    { face: "east", from: -halfD, to: halfD, at: halfW, sign: 1 },
    { face: "west", from: -halfD, to: halfD, at: -halfW, sign: -1 },
  ] as const;

  for (const side of sides) {
    const length = side.to - side.from;
    const alongX = side.face === "south" || side.face === "north";
    // Solid piers at the corners.
    m[side.face](wall, side.from, side.from + pier, 0.4, height, side.at);
    m[side.face](wall, side.to - pier, side.to, 0.4, height, side.at);

    for (let storey = 0; storey < storeys; storey++) {
      const floor = storey * storeyHeight;
      const sill = floor + Math.max(0.4, storeyHeight * 0.3);
      const head = floor + storeyHeight * 0.86;
      const from = side.from + pier;
      const to = side.to - pier;
      // Wall below and above the window band, the glass set back between.
      m[side.face](wall, from, to, Math.max(0.4, floor), sill, side.at);
      m[side.face](wall, from, to, head, floor + storeyHeight, side.at);
      m[side.face]("glass", from, to, sill, head, side.at - side.sign * 0.12);

      // Sill and head, then mullions dividing the band into panes.
      const centreAlong = (from + to) / 2;
      const span = to - from;
      for (const [y, thickness] of [[sill, 0.12], [head, 0.1]] as const) {
        m.box(
          "white",
          alongX ? [centreAlong, y, side.at + side.sign * 0.04] : [side.at + side.sign * 0.04, y, centreAlong],
          alongX ? [span, thickness, 0.22] : [0.22, thickness, span],
          true,
        );
      }
      const panes = Math.max(2, Math.round(length / 1.9));
      for (let i = 1; i < panes; i++) {
        const along = from + (span * i) / panes;
        // Every fourth division is a wider structural pier.
        const structural = i % 4 === 0;
        m.box(
          structural ? "white" : "dark",
          alongX
            ? [along, (sill + head) / 2, side.at - side.sign * 0.04]
            : [side.at - side.sign * 0.04, (sill + head) / 2, along],
          alongX
            ? [structural ? 0.34 : 0.07, head - sill, 0.2]
            : [0.2, head - sill, structural ? 0.34 : 0.07],
        );
      }
    }
  }

  // Floor edges projecting as thin bands.
  for (let storey = 1; storey < storeys; storey++) {
    m.box("white", [0, storey * storeyHeight, 0], [width + 0.3, 0.16, depth + 0.3], true);
  }

  if (o.roof === "hip") {
    const overhang = 1;
    const eaveW = halfW + overhang;
    const eaveD = halfD + overhang;
    const eaveY = height + 0.32;
    const roofRise = Math.min(3.2, eaveD * 0.42);
    const ridgeY = eaveY + roofRise;
    // The ridge is as long as the plan is longer than it is deep.
    const ridgeHalf = Math.max(0, eaveW - eaveD);
    // Soffit and fascia under the eaves.
    m.box("white", [0, height + 0.16, 0], [eaveW * 2, 0.32, eaveD * 2], true);
    const cover = o.roofMaterial ?? "roofDark";
    if (o.skylight) {
      addSkylightRoof(m, cover, eaveW, eaveD, eaveY);
      return finishBlock(m, o);
    }
    m.polygon(cover, [[-eaveW, eaveY, eaveD], [eaveW, eaveY, eaveD], [ridgeHalf, ridgeY, 0], [-ridgeHalf, ridgeY, 0]]);
    m.polygon(cover, [[eaveW, eaveY, -eaveD], [-eaveW, eaveY, -eaveD], [-ridgeHalf, ridgeY, 0], [ridgeHalf, ridgeY, 0]]);
    m.polygon(cover, [[eaveW, eaveY, eaveD], [eaveW, eaveY, -eaveD], [ridgeHalf, ridgeY, 0]]);
    m.polygon(cover, [[-eaveW, eaveY, -eaveD], [-eaveW, eaveY, eaveD], [-ridgeHalf, ridgeY, 0]]);
    // Ridge capping.
    if (ridgeHalf > 0) m.box("dark", [0, ridgeY + 0.04, 0], [ridgeHalf * 2 + 0.3, 0.18, 0.4]);
  } else {
    // Flat roof behind a parapet.
    m.box(wall, [0, height + 0.3, 0], [width + 0.24, 0.6, depth + 0.24]);
    m.box(o.flatTop ?? "dark", [0, height + 0.64, 0], [width + 0.4, 0.1, depth + 0.4], true);
    if (o.rooflight) m.box("white", [0, height + 0.72, 0], [width * 0.55, 0.08, depth * 0.5]);
  }
  finishBlock(m, o);
}

// The entrance portico and the ground shade of an office block.
function finishBlock(m: ModelBuilder, o: BlockOptions) {
  const { width, depth, height } = o;
  const halfW = width / 2;
  const halfD = depth / 2;
  const s = o.entrance;
  if (s !== 0) {
    // Flat white portico on columns over glass doors, up a broad step, on
    // the south (s = 1) or north (s = -1) side.
    const canopyWidth = Math.min(10, width * 0.34);
    const reach = Math.min(4.5, canopyWidth * 0.5);
    const canopyY = Math.min(3.3, height - 0.8);
    const doorTop = canopyY - 0.5;
    m.box("concrete", [0, 0.12, s * (halfD + reach / 2 + 0.3)], [canopyWidth + 1.5, 0.24, reach + 0.6]);
    m.box("white", [0, canopyY, s * (halfD + reach / 2)], [canopyWidth, 0.34, reach], true);
    m.box("dark", [0, canopyY - 0.2, s * (halfD + reach / 2)], [canopyWidth - 0.2, 0.06, reach - 0.2], true);
    const columns = canopyWidth > 8 ? 4 : 2;
    for (let i = 0; i < columns; i++) {
      const x = -canopyWidth / 2 + 0.5 + ((canopyWidth - 1) * i) / (columns - 1);
      m.box("white", [x, (canopyY + 0.24) / 2, s * (halfD + reach - 0.5)], [0.4, canopyY - 0.24, 0.4]);
    }
    const doorWidth = Math.min(3.2, canopyWidth * 0.45);
    m[s > 0 ? "south" : "north"]("glass", -doorWidth / 2, doorWidth / 2, 0.4, doorTop, s * (halfD + 0.06));
    m.box("dark", [0, doorTop + 0.06, s * (halfD + 0.08)], [doorWidth + 0.3, 0.14, 0.2]);
    m.box("dark", [0, (doorTop + 0.4) / 2, s * (halfD + 0.08)], [0.08, doorTop - 0.4, 0.14]);
    for (const x of [-doorWidth / 2 - 0.08, doorWidth / 2 + 0.08]) {
      m.box("dark", [x, (doorTop + 0.4) / 2, s * (halfD + 0.08)], [0.16, doorTop - 0.3, 0.2]);
    }
  }

  groundShade(m, halfW + 0.1, halfD + 0.1);
}

// Hipped roof that stops short of a ridge: the four slopes rise to a flat
// top carrying a long barrel vault of translucent sheet with white ribs
// (the security post in the aerial photo).
function addSkylightRoof(m: ModelBuilder, cover: string, eaveW: number, eaveD: number, eaveY: number) {
  // The slopes are the same width all round.
  const band = eaveD * 0.42;
  const innerW = eaveW - band;
  const innerD = eaveD - band;
  const topY = eaveY + band * 0.36;
  m.polygon(cover, [[-eaveW, eaveY, eaveD], [eaveW, eaveY, eaveD], [innerW, topY, innerD], [-innerW, topY, innerD]]);
  m.polygon(cover, [[eaveW, eaveY, -eaveD], [-eaveW, eaveY, -eaveD], [-innerW, topY, -innerD], [innerW, topY, -innerD]]);
  m.polygon(cover, [[eaveW, eaveY, eaveD], [eaveW, eaveY, -eaveD], [innerW, topY, -innerD], [innerW, topY, innerD]]);
  m.polygon(cover, [[-eaveW, eaveY, -eaveD], [-eaveW, eaveY, eaveD], [-innerW, topY, innerD], [-innerW, topY, -innerD]]);
  // Hip cappings up the four corners, and round the top.
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    m.bar("steel", [sx * eaveW, eaveY + 0.05, sz * eaveD], [sx * innerW, topY + 0.05, sz * innerD], 0.14);
  }
  m.top(cover, -innerW, innerW, -innerD, innerD, topY);
  m.box("steel", [0, topY + 0.04, innerD], [innerW * 2, 0.1, 0.14]);
  m.box("steel", [0, topY + 0.04, -innerD], [innerW * 2, 0.1, 0.14]);

  // Barrel vault along x on a low upstand, a little in from the top's edge.
  const halfL = innerW - 0.5;
  const halfS = innerD - 0.35;
  const curb = topY + 0.3;
  m.box(cover, [0, (topY + curb) / 2, 0], [halfL * 2, curb - topY, halfS * 2]);
  const rise = Math.min(halfS * 0.75, 2.4);
  const segments = 10;
  const arch = (grow: number) =>
    Array.from({ length: segments + 1 }, (_, i): [number, number] => {
      const angle = (Math.PI * i) / segments;
      return [-(halfS + grow) * Math.cos(angle), curb + (rise + grow) * Math.sin(angle)];
    });
  const strip = (material: string, points: [number, number][], x0: number, x1: number) => {
    for (let i = 0; i < segments; i++) {
      const [za, ya] = points[i];
      const [zb, yb] = points[i + 1];
      m.polygon(material, [[x0, yb, zb], [x1, yb, zb], [x1, ya, za], [x0, ya, za]]);
    }
  };
  strip("polycarbonate", arch(0), -halfL, halfL);
  // Closed ends, drawn from both sides.
  for (const x of [-halfL, halfL]) {
    const end = arch(0).map(([z, y]): Vec3 => [x, y, z]);
    m.polygon("polycarbonate", end);
    m.polygon("polycarbonate", [...end].reverse());
  }
  const ribs = Math.max(4, Math.round((halfL * 2) / 2.2));
  for (let i = 0; i <= ribs; i++) {
    const x = -halfL + (halfL * 2 * i) / ribs;
    strip("white", arch(0.05), Math.max(-halfL, x - 0.07), Math.min(halfL, x + 0.07));
  }
}

// Barrel vault over the lane between two halls: a smooth segmental arch of
// pale sky-blue sheet springing from the hall eaves, with subtle white ribs
// and royal-blue curved arch fascias at both ends, open underneath.
function addVault(m: ModelBuilder, width: number, depth: number, spring: number) {
  // Tuck slightly inward from the hall walls so the arch springs cleanly right
  // at the neighbouring eave gutters without intersecting the main roof slopes.
  const inset = Math.min(0.35, width * 0.08);
  const halfW = width / 2 - inset;
  const halfD = depth / 2 + 0.55;
  const rise = Math.min(width * 0.26, 2.3);
  const segments = 14;
  const arch = (radiusOffset: number) =>
    Array.from({ length: segments + 1 }, (_, i) => {
      const angle = (Math.PI * i) / segments;
      return [-(halfW + radiusOffset) * Math.cos(angle), spring + (rise + radiusOffset) * Math.sin(angle)] as const;
    });
  const shell = arch(0);
  const ribs = arch(0.045);

  const strip = (material: string, points: readonly (readonly [number, number])[], z0: number, z1: number) => {
    for (let i = 0; i < segments; i++) {
      const [xa, ya] = points[i];
      const [xb, yb] = points[i + 1];
      m.polygon(material, [[xb, yb, z1], [xb, yb, z0], [xa, ya, z0], [xa, ya, z1]]);
    }
  };
  strip("roofVaultBlue", shell, -halfD, halfD);

  // Subtle transverse white ribs along the vault.
  const count = Math.max(2, Math.round(depth / 3.2));
  for (let i = 1; i < count; i++) {
    const z = -halfD + ((halfD * 2) * i) / count;
    strip("white", ribs, Math.max(-halfD, z - 0.06), Math.min(halfD, z + 0.06));
  }

  // Royal-blue curved arch fascia closing the south and north front lips.
  const fasciaDrop = 0.28;
  for (let i = 0; i < segments; i++) {
    const [xa, ya] = shell[i];
    const [xb, yb] = shell[i + 1];
    m.polygon("royalBlue", [[xa, ya - fasciaDrop, halfD], [xb, yb - fasciaDrop, halfD], [xb, yb, halfD], [xa, ya, halfD]]);
    m.polygon("royalBlue", [[xb, yb - fasciaDrop, -halfD], [xa, ya - fasciaDrop, -halfD], [xa, ya, -halfD], [xb, yb, -halfD]]);
  }

  // Gutters along the springing line on both sides.
  for (const x of [-halfW + 0.12, halfW - 0.12]) {
    m.box("royalBlue", [x, spring - 0.12, 0], [0.28, 0.22, halfD * 2], true);
  }
}

// Office wrapped round courtyards: two full-depth side wings and cross wings
// between them, each a flat-roofed block with ribbon windows and a coloured
// roof cap. Courts are lawns.
function addCourtyard(
  m: ModelBuilder,
  width: number,
  depth: number,
  height: number,
  storeys: number,
  courts: number,
  roofMaterial: string,
) {
  const wing = Math.min(7, width * 0.3);
  const crossWings = courts + 1;
  const court = (depth - crossWings * wing) / courts;
  const block = (cx: number, cz: number, w: number, d: number, entrance: boolean) => {
    m.setOrigin(cx, 0, cz);
    addBlock(m, { width: w, depth: d, height, storeys, roof: "flat", wall: "render", entrance: entrance ? 1 : 0, flatTop: roofMaterial });
  };
  block(-width / 2 + wing / 2, 0, wing, depth, false);
  block(width / 2 - wing / 2, 0, wing, depth, false);
  for (let i = 0; i < crossWings; i++) {
    const cz = -depth / 2 + wing / 2 + i * (wing + court);
    block(0, cz, width - 2 * wing, wing, i === crossWings - 1);
  }
  m.setOrigin(0, 0, 0);
  for (let i = 0; i < courts; i++) {
    const z0 = -depth / 2 + wing + i * (wing + court);
    m.top("grass", -width / 2 + wing, width / 2 - wing, z0, z0 + court, 0.06);
  }
}

// Water treatment: open concrete basins in a 2 x 3 grid and a pump shed at
// the south end.
function addTreatment(m: ModelBuilder, width: number, depth: number) {
  const halfW = width / 2;
  const halfD = depth / 2;
  const shedDepth = 4;
  const basinZ0 = -halfD + 0.4;
  const basinZ1 = halfD - shedDepth - 0.8;
  const cols = 2;
  const rows = 3;
  const cellW = (width - 0.8) / cols;
  const cellD = (basinZ1 - basinZ0) / rows;
  const wallH = 1.2;
  m.top("concrete", -halfW, halfW, -halfD, halfD, 0.04);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const x0 = -halfW + 0.4 + c * cellW;
      const z0 = basinZ0 + r * cellD;
      m.top("water", x0 + 0.2, x0 + cellW - 0.2, z0 + 0.2, z0 + cellD - 0.2, wallH - 0.3);
      m.box("concrete", [x0 + cellW / 2, wallH / 2, z0 + 0.1], [cellW, wallH, 0.2]);
      m.box("concrete", [x0 + cellW / 2, wallH / 2, z0 + cellD - 0.1], [cellW, wallH, 0.2]);
      m.box("concrete", [x0 + 0.1, wallH / 2, z0 + cellD / 2], [0.2, wallH, cellD]);
      m.box("concrete", [x0 + cellW - 0.1, wallH / 2, z0 + cellD / 2], [0.2, wallH, cellD]);
    }
  }
  // Handrail round the basins.
  m.box("yellow", [0, wallH + 0.9, basinZ0], [width - 0.8, 0.06, 0.06], true);
  m.box("yellow", [0, wallH + 0.9, basinZ1], [width - 0.8, 0.06, 0.06], true);
  // Pump shed.
  const shedZ = halfD - shedDepth / 2;
  m.box("cladBlue", [0, 1.6, shedZ], [width - 1, 3.2, shedDepth]);
  m.polygon("roofLightBlue", [[-halfW, 3.2, halfD + 0.3], [halfW, 3.2, halfD + 0.3], [halfW, 3.7, halfD - shedDepth - 0.3], [-halfW, 3.7, halfD - shedDepth - 0.3]]);
  m.south("door", -0.6, 0.6, 0.1, 2.2, halfD - 0.48);
  groundShade(m, halfW, halfD);
}

// Open canopy: a flat white roof with a fascia, on two rows of steel posts.
function addCanopy(m: ModelBuilder, width: number, depth: number, height: number) {
  const halfW = width / 2;
  const halfD = depth / 2;
  m.box("white", [0, height + 0.2, 0], [width + 0.6, 0.4, depth + 0.6], true);
  m.box("steel", [0, height - 0.05, 0], [width - 0.4, 0.1, depth - 0.4], true);
  const posts = Math.max(2, Math.round(depth / 4.5));
  for (let i = 0; i <= posts; i++) {
    const z = -halfD + 0.3 + ((depth - 0.6) * i) / posts;
    for (const x of [-halfW + 0.3, halfW - 0.3]) m.box("steel", [x, height / 2, z], [0.18, height, 0.18]);
  }
  m.top("concrete", -halfW, halfW, -halfD, halfD, 0.05);
  groundShade(m, halfW + 0.3, halfD + 0.3);
}

// Guard post: glazed all round under an oversailing flat roof.
function addKiosk(m: ModelBuilder, width: number, depth: number, height: number) {
  const halfW = width / 2;
  const halfD = depth / 2;
  m.box("concrete", [0, 0.15, 0], [width + 0.3, 0.3, depth + 0.3]);
  m.box("render", [0, 0.7, 0], [width, 0.8, depth]);
  m.box("glass", [0, 1.75, 0], [width - 0.1, 1.3, depth - 0.1]);
  m.box("render", [0, height - 0.3, 0], [width, 0.6, depth]);
  for (const x of [-halfW + 0.12, halfW - 0.12]) {
    for (const z of [-halfD + 0.12, halfD - 0.12]) {
      m.box("white", [x, 1.75, z], [0.24, 1.3, 0.24]);
    }
  }
  m.east("door", -0.5, 0.5, 0.3, 2.3, halfW + 0.03);
  m.box("dark", [0, height + 0.1, 0], [width + 1.4, 0.2, depth + 1.4], true);
  groundShade(m, halfW + 0.15, halfD + 0.15);
}

// Open parking shed: no walls, only steel posts and a run of low pitched
// roofs of trapezoidal sheet side by side, ridges along x (width), gutters
// in the valleys.
function addParkingShed(m: ModelBuilder, width: number, depth: number, height: number, bays: number, roof: string) {
  const halfW = width / 2;
  const halfD = depth / 2;
  const bay = depth / bays;
  const rise = parkingRise(bay);
  const top = height + rise;
  for (let i = 0; i < bays; i++) {
    const z0 = -halfD + i * bay;
    const z1 = z0 + bay;
    const zr = z0 + bay / 2;
    // North and south slopes; U along the shed so the ribs run downhill.
    // Each slope starts somewhere else on the sheet texture, so the rust
    // patches don't repeat from one slope to the next.
    const offset = (n: number): [number, number] => [n * 5.3 + width * 0.37, n * 3.1 + depth * 0.61];
    m.polygon(roof, [[halfW, height, z0], [-halfW, height, z0], [-halfW, top, zr], [halfW, top, zr]], offset(i * 2));
    m.polygon(roof, [[-halfW, height, z1], [halfW, height, z1], [halfW, top, zr], [-halfW, top, zr]], offset(i * 2 + 1));
    m.box("postSteel", [0, top + 0.03, zr], [width, 0.06, 0.2]);
  }
  // Gutters along the eaves and valleys.
  for (let i = 0; i <= bays; i++) {
    m.box("postSteel", [0, height - 0.08, -halfD + i * bay], [width + 0.1, 0.16, 0.18], true);
  }
  // Frames about every 6 m: a pitched rafter over each span, posts at
  // every gutter line.
  const spans = Math.max(1, Math.round(width / 6));
  for (let j = 0; j <= spans; j++) {
    const x = -halfW + 0.12 + ((width - 0.24) * j) / spans;
    for (let i = 0; i < bays; i++) {
      const z0 = -halfD + i * bay;
      m.bar("postSteel", [x, height - 0.05, z0], [x, top - 0.05, z0 + bay / 2], 0.12);
      m.bar("postSteel", [x, top - 0.05, z0 + bay / 2], [x, height - 0.05, z0 + bay], 0.12);
    }
    for (let i = 0; i <= bays; i++) {
      const z = Math.max(-halfD + 0.1, Math.min(halfD - 0.1, -halfD + i * bay));
      m.box("postSteel", [x, height / 2, z], [0.16, height, 0.16]);
    }
  }
}

const PARKING_ROOFS = { blue: "parkingRoofBlue", rusty: "parkingRoofRusty", red: "parkingRoofRed" } as const;

const CLADDING = { blue: "cladBlue", white: "cladWhite" } as const;
const ROOFING = { blue: "roofBlue", lightBlue: "roofLightBlue", skyBlue: "roofSkyBlue" } as const;
const ROOF_COLORS: Record<RoofColor, string> = { dark: "roofDark", navy: "roofNavy", grey: "roofGrey", white: "white" };

// Solar layout in the hall's own frame: a hall with its ridge along x is
// built with its ridge along z and turned, so its east slope faces north.
function localSolar(solar: SolarLayout | undefined, ridge: "x" | "z"): HallOptions["solar"] {
  if (!solar || solar === "both" || solar === "grid") return solar;
  if (ridge === "z") return solar === "east" || solar === "west" ? solar : undefined;
  if (solar === "north") return "east";
  if (solar === "south") return "west";
  return undefined;
}

// A hall whose ridges run along x is the standard hall turned a quarter
// turn. Returns that rotation so the caller can apply it.
export function hallTurn(building: BuildingData): number {
  return building.style.kind === "hall" && building.style.ridge === "x" ? Math.PI / 2 : 0;
}

export function buildBuildingModel(building: BuildingData): ModelPart[] {
  const m = new ModelBuilder();
  const { style, height } = building;
  const [width, depth] = building.size;

  if (style.kind === "hall") {
    const alongX = style.ridge === "x";
    const office = style.frontOffice ?? 0;
    const hallWidth = alongX ? depth : width;
    const hallDepth = (alongX ? width : depth) - office;
    m.setOrigin(0, 0, -office / 2);
    if (style.facade) {
      addPhotoHall(m, hallWidth, hallDepth, height, ROOFING[style.roof], style.facade);
    } else {
      addHall(m, {
        width: hallWidth,
        depth: hallDepth,
        height,
        bays: style.bays,
        cladding: CLADDING[style.cladding],
        roof: ROOFING[style.roof],
        glazed: style.glazed ?? false,
        plainSouth: office > 0,
        solar: localSolar(style.solar, style.ridge),
        open: style.open,
      });
    }
    if (office > 0) {
      // Two-storey office built against the door end of the hall.
      m.setOrigin(0, 0, hallDepth / 2);
      addBlock(m, {
        width: hallWidth,
        depth: office,
        height: Math.min(6.4, height - 1.5),
        storeys: 2,
        roof: "flat",
        wall: "renderGrey",
        entrance: 1,
      });
    }
  } else if (style.kind === "office") {
    addBlock(m, {
      width,
      depth,
      height,
      storeys: style.storeys,
      roof: style.roof,
      wall: "render",
      entrance: style.entrance === "north" ? -1 : 1,
      roofMaterial: ROOF_COLORS[style.roofColor ?? "dark"],
      flatTop: style.roofColor ? ROOF_COLORS[style.roofColor] : undefined,
      rooflight: style.rooflight,
      skylight: style.skylight,
    });
  } else if (style.kind === "canopy") {
    addCanopy(m, width, depth, height);
  } else if (style.kind === "courtyard") {
    addCourtyard(m, width, depth, height, style.storeys, style.courts, ROOF_COLORS[style.roofColor ?? "navy"]);
  } else if (style.kind === "vault") {
    addVault(m, width, depth, height);
  } else if (style.kind === "treatment") {
    addTreatment(m, width, depth);
  } else if (style.kind === "parking") {
    addParkingShed(m, width, depth, height, style.bays, PARKING_ROOFS[style.roof]);
  } else {
    addKiosk(m, width, depth, height);
  }
  return m.build();
}
