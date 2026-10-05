import { MAIN_HALL } from "./buildings";
import { SITE } from "./companyConfig";

// Everything on the grounds that is not a building: roads, parking, the
// fence, trees and the fields around the site. Read by the environment
// renderer and by collision.

export interface Rect {
  // Centre [x, z] and size [width along x, depth along z].
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation?: number;
}

const rect = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({
  x: (minX + maxX) / 2,
  z: (minZ + maxZ) / 2,
  width: maxX - minX,
  depth: maxZ - minZ,
});

// The gate is a gap in the south fence, in line with the gate road.
export const GATE = { minX: 84, maxX: 94 };

export const ROADS: Rect[] = [
  // Gate road, from the public road up to the main halls.
  rect(85.5, 91.5, 77, SITE.maxZ + 8),
  // Lane between the main halls and the front row.
  rect(-12, 191, 71, 77),
  // Front yard road along the south fence.
  rect(-50, 191, 142.5, 151.5),
  // East service road.
  rect(184.5, 191, -34, 151.5),
  // West service road, past the material warehouse.
  rect(-64, -58.5, -30, 151.5),
  // North lane behind the main halls.
  rect(-6, 68, -4.6, -1.2),
];

// The public road outside the gate.
export const PUBLIC_ROAD: Rect = rect(-320, 460, SITE.maxZ + 8, SITE.maxZ + 19);

// Glazed canopies over the lanes between the main halls, as in the render.
export const CANOPIES: Rect[] = Array.from({ length: MAIN_HALL.count - 1 }, (_, index) => {
  const gapStart = MAIN_HALL.width + index * MAIN_HALL.pitch;
  return rect(gapStart, gapStart + (MAIN_HALL.pitch - MAIN_HALL.width), 5, MAIN_HALL.depth - 5);
});

// Open-sided motorbike shelter east of the canteen.
export const BIKE_SHELTER: Rect = rect(164, 172, 84, 120);

export interface ParkedCar {
  x: number;
  z: number;
  color: string;
}

const CAR_COLORS = ["#d9dde3", "#3f4a5a", "#9f1d1d", "#f3f4f6", "#1f3f7a", "#8a94a3", "#14181f"];

// One row of cars in front of the main office, noses toward the building.
export const PARKED_CARS: ParkedCar[] = Array.from({ length: 7 }, (_, index) => ({
  x: 119.5 + index * 5,
  z: 138.6,
  color: CAR_COLORS[index % CAR_COLORS.length],
}));

export const CAR_PARK: Rect = rect(116.5, 152.5, 136, 141.2);

export interface Tree {
  x: number;
  z: number;
  scale: number;
}

function treeLine(fromX: number, toX: number, fromZ: number, toZ: number, count: number, seed: number): Tree[] {
  return Array.from({ length: count }, (_, index) => {
    const t = count === 1 ? 0 : index / (count - 1);
    return {
      x: fromX + (toX - fromX) * t,
      z: fromZ + (toZ - fromZ) * t,
      // Deterministic size variation, so the scene is the same on every load.
      scale: 0.85 + (((index + seed) * 37) % 10) / 22,
    };
  });
}

export const TREES: Tree[] = [
  // Outside the south fence, either side of the gate.
  ...treeLine(-60, 74, SITE.maxZ + 4, SITE.maxZ + 4, 13, 1),
  ...treeLine(104, 190, SITE.maxZ + 4, SITE.maxZ + 4, 8, 4),
  // West boundary, outside the fence.
  ...treeLine(SITE.minX - 4, SITE.minX - 4, -96, 150, 14, 2),
  // Lawn south of the material warehouse.
  ...treeLine(-50, -14, 52, 52, 4, 7),
  // North-west corner.
  ...treeLine(-52, -22, -72, -94, 4, 3),
  // East boundary, outside the fence.
  ...treeLine(SITE.maxX + 4, SITE.maxX + 4, -96, 136, 12, 5),
  // Green strip beside the office.
  ...treeLine(159, 160, 108, 130, 3, 6),
  // North-east lawn.
  ...treeLine(140, 180, -84, -92, 4, 8),
];

// Grass inside the fence.
export const LAWNS: Rect[] = [
  rect(-56, -10, 46, 60),
  rect(-56, -18, -100, -66),
  rect(157, 162.5, 104, 132),
  rect(132, 182, -100, -72),
  rect(-10, 80, 137.5, 140.5),
];

export interface Field extends Rect {
  color: string;
}

// Rice fields and farmland around the factory, as in the aerial photo.
export const FIELDS: Field[] = [
  { ...rect(-320, -80, -240, 20), color: "#7fb65c" },
  { ...rect(-320, -80, 28, 156), color: "#98c56d" },
  { ...rect(-260, -76, -330, -246), color: "#b9c97c" },
  { ...rect(-70, 120, -330, -116), color: "#86bd63" },
  { ...rect(128, 460, -330, -116), color: "#a6cb7b" },
  { ...rect(208, 460, -108, 40), color: "#79b157" },
  { ...rect(208, 460, 48, 156), color: "#94c16b" },
  { ...rect(-320, 60, 184, 380), color: "#8dc067" },
  { ...rect(68, 460, 184, 380), color: "#7cb45a" },
];

// Things other than buildings that the visitor cannot walk through.
export const OBSTACLES: Rect[] = [CAR_PARK];
