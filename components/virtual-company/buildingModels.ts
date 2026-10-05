import { gableRise, type BuildingData } from "@/lib/virtual-company/buildings";
import { GROUND_SHADE_WIDTH } from "./campusMaterials";
import { ModelBuilder, type ModelPart, type Vec3 } from "./meshBuilder";

// Exterior models for the three kinds of building. Each function adds faces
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

  // Plinth, standing slightly proud of the cladding.
  m.box("concrete", [0, PLINTH / 2, 0], [width + 0.18, PLINTH, depth + 0.18]);

  // Long side walls.
  m.east(cladding, -halfD, halfD, PLINTH, height, halfW);
  m.west(cladding, -halfD, halfD, PLINTH, height, -halfW);

  for (const side of [1, -1] as const) {
    const x = side * halfW;
    const face = side === 1 ? "east" : "west";
    const out = (distance: number) => x + side * distance;

    // Daylight band of translucent sheet under the eaves, in a frame.
    const bandTop = height - (height >= 7 ? 1.3 : 0.8);
    const bandBottom = bandTop - (height >= 7 ? 1.3 : 0.9);
    m[face]("polycarbonate", -halfD + 2.5, halfD - 2.5, bandBottom, bandTop, out(0.04));
    m.box("white", [out(0.05), bandTop + 0.05, 0], [0.1, 0.1, depth - 5]);
    m.box("white", [out(0.05), bandBottom - 0.05, 0], [0.1, 0.1, depth - 5]);

    // Ground-floor glazing for staff buildings.
    if (o.glazed) {
      m[face]("glass", -halfD + 2.5, halfD - 2.5, 1.1, 2.7, out(0.04));
      m.box("white", [out(0.05), 2.76, 0], [0.12, 0.12, depth - 5]);
      m.box("white", [out(0.05), 1.04, 0], [0.12, 0.12, depth - 5]);
    }

    // Gutter along the eave, with downpipes at each portal frame.
    m.box("trimBlue", [out(eaveOverhang - 0.1), height - slope * eaveOverhang - 0.16, 0], [0.3, 0.24, depth + 1.4], true);
    const frames = Math.max(2, Math.round(depth / 7.5));
    for (let i = 0; i <= frames; i++) {
      const z = -halfD + 0.4 + ((depth - 0.8) * i) / frames;
      m.box("white", [out(0.1), (height + PLINTH) / 2, z], [0.16, height - PLINTH, 0.16]);
      if (o.glazed && i < frames) {
        const next = -halfD + 0.4 + ((depth - 0.8) * (i + 0.5)) / frames;
        m.box("white", [out(0.06), 1.9, next], [0.08, 1.6, 0.08]);
      }
    }

    // Fire exits along long halls.
    const exits = Math.floor(depth / 24);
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
    m.south(cladding, x0, x1, PLINTH, height, halfD);
    m.polygon(cladding, [[x0, height, halfD], [x1, height, halfD], [mid, ridge, halfD]]);
    m.north(cladding, x0, x1, PLINTH, height, -halfD);
    m.polygon(cladding, [[x1, height, -halfD], [x0, height, -halfD], [mid, ridge, -halfD]]);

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

    // Translucent roof sheets, lifted a few centimetres off the slope.
    const sheets = Math.max(1, Math.floor(depth / 9));
    for (let i = 0; i < sheets; i++) {
      const z = -halfD + (depth * (i + 0.5)) / sheets;
      for (const side of [1, -1] as const) {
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
    const ventHalf = Math.min(1.1, bayWidth * 0.09);
    const ventSouth = halfD - 2.5;
    const ventNorth = -halfD + 2.5;
    const ventBase = ridge - slope * ventHalf;
    const ventEave = ventBase + 0.7;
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
    }
  }

  groundShade(m, halfW + 0.09, halfD + 0.09);
}

interface BlockOptions {
  width: number;
  depth: number;
  height: number;
  storeys: number;
  roof: "hip" | "flat";
  wall: string;
  // Main entrance with a canopy on the south side.
  entrance: boolean;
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
    m.polygon("roofDark", [[-eaveW, eaveY, eaveD], [eaveW, eaveY, eaveD], [ridgeHalf, ridgeY, 0], [-ridgeHalf, ridgeY, 0]]);
    m.polygon("roofDark", [[eaveW, eaveY, -eaveD], [-eaveW, eaveY, -eaveD], [-ridgeHalf, ridgeY, 0], [ridgeHalf, ridgeY, 0]]);
    m.polygon("roofDark", [[eaveW, eaveY, eaveD], [eaveW, eaveY, -eaveD], [ridgeHalf, ridgeY, 0]]);
    m.polygon("roofDark", [[-eaveW, eaveY, -eaveD], [-eaveW, eaveY, eaveD], [-ridgeHalf, ridgeY, 0]]);
    // Ridge capping.
    if (ridgeHalf > 0) m.box("dark", [0, ridgeY + 0.04, 0], [ridgeHalf * 2 + 0.3, 0.18, 0.4]);
  } else {
    // Flat roof behind a parapet.
    m.box(wall, [0, height + 0.3, 0], [width + 0.24, 0.6, depth + 0.24]);
    m.box("dark", [0, height + 0.64, 0], [width + 0.4, 0.1, depth + 0.4], true);
  }

  if (o.entrance) {
    // Canopy on two columns over glass doors, up a broad step.
    const canopyWidth = Math.min(10, width * 0.34);
    const reach = Math.min(4.5, canopyWidth * 0.5);
    const canopyY = Math.min(3.3, height - 0.8);
    const doorTop = canopyY - 0.5;
    m.box("concrete", [0, 0.12, halfD + reach / 2 + 0.3], [canopyWidth + 1.5, 0.24, reach + 0.6]);
    m.box("dark", [0, canopyY, halfD + reach / 2], [canopyWidth, 0.34, reach], true);
    for (const x of [-canopyWidth / 2 + 0.5, canopyWidth / 2 - 0.5]) {
      m.box("white", [x, (canopyY + 0.24) / 2, halfD + reach - 0.5], [0.4, canopyY - 0.24, 0.4]);
    }
    const doorWidth = Math.min(3.2, canopyWidth * 0.45);
    m.south("glass", -doorWidth / 2, doorWidth / 2, 0.4, doorTop, halfD + 0.06);
    m.box("dark", [0, doorTop + 0.06, halfD + 0.08], [doorWidth + 0.3, 0.14, 0.2]);
    m.box("dark", [0, (doorTop + 0.4) / 2, halfD + 0.08], [0.08, doorTop - 0.4, 0.14]);
    for (const x of [-doorWidth / 2 - 0.08, doorWidth / 2 + 0.08]) {
      m.box("dark", [x, (doorTop + 0.4) / 2, halfD + 0.08], [0.16, doorTop - 0.3, 0.2]);
    }
  }

  groundShade(m, halfW + 0.1, halfD + 0.1);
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

const CLADDING = { blue: "cladBlue", white: "cladWhite" } as const;
const ROOFING = { blue: "roofBlue", lightBlue: "roofLightBlue" } as const;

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
    addHall(m, {
      width: hallWidth,
      depth: hallDepth,
      height,
      bays: style.bays,
      cladding: CLADDING[style.cladding],
      roof: ROOFING[style.roof],
      glazed: style.glazed ?? false,
      plainSouth: office > 0,
    });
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
        entrance: true,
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
      entrance: true,
    });
  } else {
    addKiosk(m, width, depth, height);
  }
  return m.build();
}
