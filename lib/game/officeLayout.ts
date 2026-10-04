import type { Footprint } from "./grid";
import { ROOM } from "./officeConfig";

// Furniture placement for the office. The renderer draws from these
// definitions and OBSTACLES derives the collision footprints from them, so
// moving a piece of furniture here moves both.

const HALF_W = ROOM.width / 2;
const HALF_D = ROOM.depth / 2;

export type Vec3 = [number, number, number];

export type DeskAccessory = "mug" | "plant" | "books" | "lamp";

export interface DeskDef {
  id: string;
  position: Vec3;
  width?: number;
  topColor?: string;
  screenColor?: string;
  chairColor?: string;
  // Chair shift along the desk (x) and its turn, for a lived-in look.
  chairOffset?: number;
  chairRotation?: number;
  accessory: DeskAccessory;
  accessorySide?: 1 | -1;
}

export const DESK_DEFAULT_WIDTH = 2;
export const DESK_DEPTH = 0.95;
// Distance from the desk centre to its chair, toward +z.
export const DESK_CHAIR_DISTANCE = 0.95;
export const CHAIR_FOOTPRINT = 0.6;

export const DESKS: DeskDef[] = [
  { id: "a1", position: [-7.5, 0, -5], accessory: "plant", chairColor: "#4f6bd8" },
  { id: "a2", position: [-1.6, 0, -5.1], width: 2.3, accessory: "books", accessorySide: -1, screenColor: "#a5f0c5", chairColor: "#ef6f6c", chairOffset: 0.15 },
  { id: "a3", position: [4.4, 0, -5], accessory: "lamp", topColor: "#f6e3c5", chairColor: "#4f6bd8", chairRotation: -0.35 },
  { id: "b1", position: [-7.4, 0, -1.5], width: 2.2, accessory: "mug", accessorySide: -1, screenColor: "#ffd9a0", chairColor: "#3fb7a5", chairOffset: -0.1 },
  { id: "b2", position: [-1.5, 0, -1.4], accessory: "lamp", topColor: "#f6e3c5", chairColor: "#4f6bd8", chairRotation: 0.5, chairOffset: 0.2 },
  { id: "b3", position: [4.5, 0, -1.5], width: 2.3, accessory: "plant", accessorySide: -1, screenColor: "#c9b8ff", chairColor: "#f2a65a" },
];

export const MEETING = {
  position: [6.2, 0, 4.9] as Vec3,
  tableWidth: 4,
  tableDepth: 1.7,
  // Chairs sit at these x offsets on both long sides of the table.
  seatXs: [-1.2, 0, 1.2],
  seatDistance: 1.35,
};

// The sofa stands with its back to the left wall, facing +x.
export const LOUNGE = {
  position: [-HALF_W + 0.65, 0, 5] as Vec3,
  sofaLength: 2.6,
  sofaArmWidth: 0.26,
  sofaDepth: 0.95,
  coffeeTableOffset: 1.9,
  coffeeTableRadius: 0.6,
};

export interface CabinetDef {
  id: string;
  position: Vec3;
  height: number;
  color: string;
  plantOnTop?: boolean;
}

export const CABINET_WIDTH = 1.1;
export const CABINET_DEPTH = 0.55;

// Cabinets stand against the left wall, drawers facing +x.
export const CABINETS: CabinetDef[] = [
  { id: "tall", position: [-HALF_W + 0.3, 0, -5.6], height: 1.9, color: "#d9e2ec" },
  { id: "short", position: [-HALF_W + 0.3, 0, -4.4], height: 1, color: "#c9d6e3", plantOnTop: true },
];

export interface PlantDef {
  id: string;
  position: Vec3;
  scale: number;
}

export const PLANT_FOOTPRINT = 0.6;

export const PLANTS: PlantDef[] = [
  { id: "back-left", position: [-HALF_W + 0.9, 0, -HALF_D + 0.9], scale: 1.15 },
  { id: "back-right", position: [HALF_W - 0.9, 0, -HALF_D + 0.9], scale: 1 },
  { id: "front-right", position: [HALF_W - 0.9, 0, HALF_D - 0.9], scale: 1.1 },
  { id: "front-left", position: [-HALF_W + 0.8, 0, HALF_D - 0.8], scale: 0.9 },
  { id: "front-mid", position: [0.2, 0, HALF_D - 0.9], scale: 0.8 },
];

function chairFootprint(x: number, z: number): Footprint {
  return { x, z, width: CHAIR_FOOTPRINT, depth: CHAIR_FOOTPRINT };
}

export const OBSTACLES: Footprint[] = [
  ...DESKS.flatMap(({ position: [x, , z], width = DESK_DEFAULT_WIDTH, chairOffset = 0 }) => [
    { x, z, width, depth: DESK_DEPTH },
    chairFootprint(x + chairOffset, z + DESK_CHAIR_DISTANCE),
  ]),

  {
    x: MEETING.position[0],
    z: MEETING.position[2],
    width: MEETING.tableWidth,
    depth: MEETING.tableDepth,
  },
  ...MEETING.seatXs.flatMap((seatX) => [
    chairFootprint(MEETING.position[0] + seatX, MEETING.position[2] - MEETING.seatDistance),
    chairFootprint(MEETING.position[0] + seatX, MEETING.position[2] + MEETING.seatDistance),
  ]),

  {
    x: LOUNGE.position[0],
    z: LOUNGE.position[2],
    width: LOUNGE.sofaDepth,
    depth: LOUNGE.sofaLength + LOUNGE.sofaArmWidth,
  },
  {
    x: LOUNGE.position[0] + LOUNGE.coffeeTableOffset,
    z: LOUNGE.position[2],
    width: LOUNGE.coffeeTableRadius * 2,
    depth: LOUNGE.coffeeTableRadius * 2,
  },

  ...CABINETS.map(({ position: [x, , z] }) => ({
    x,
    z,
    width: CABINET_DEPTH,
    depth: CABINET_WIDTH,
  })),

  ...PLANTS.map(({ position: [x, , z], scale }) => ({
    x,
    z,
    width: PLANT_FOOTPRINT * scale,
    depth: PLANT_FOOTPRINT * scale,
  })),
];
