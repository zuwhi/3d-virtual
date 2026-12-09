import { gableRise, type BuildingData } from "./buildings";

// The inside of a building, for the interior view. A room fills the
// building's footprint inside walls of WALL thickness. Hall rooms are open up
// to the underside of the pitched roofs, with a row of columns under each
// valley; offices and other blocks show their ground floor.
//
// Coordinates inside a room are the building's own frame (u along its width,
// v along its depth, from its centre), turned and placed like the building.

const WALL = 0.35;
// Office storey height, for the ground-floor ceiling.
const STOREY = 3.6;

// Kinds with no inside to visit: open roofs, parking sheds and the
// treatment plant.
const NOT_ENTERABLE = new Set<BuildingData["style"]["kind"]>(["vault", "canopy", "treatment", "parking"]);

export function isEnterable(building: BuildingData): boolean {
  const { style } = building;
  // Open-sided halls are walked into directly.
  if (style.kind === "hall" && style.open) return false;
  return !NOT_ENTERABLE.has(style.kind);
}

export type Side = "north" | "south" | "east" | "west";

export interface Bay {
  // Span of the bay across the ridges, in the room frame.
  from: number;
  to: number;
  // Height of the ridge above the floor.
  ridge: number;
}

export interface Room {
  building: BuildingData;
  // Inner half-width (u) and half-depth (v).
  halfWidth: number;
  halfDepth: number;
  // Wall height up to the eaves or ceiling.
  height: number;
  // Hall roofs: the axis the ridges run along, and one entry per bay.
  ridge: "u" | "v" | null;
  bays: Bay[];
  columns: [number, number][];
  // Where the visitor came in, in the room frame: the wall and the position
  // along it. The door is drawn there.
  door: { side: Side; along: number };
  // Where the camera arrives inside, and the point outside it returns to,
  // with headings.
  spawn: { x: number; z: number; yaw: number };
  exit: { x: number; z: number; yaw: number };
}

export function toRoomFrame(building: BuildingData, x: number, z: number): [number, number] {
  const angle = building.rotation ?? 0;
  const dx = x - building.position[0];
  const dz = z - building.position[1];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [dx * cos - dz * sin, dx * sin + dz * cos];
}

export function fromRoomFrame(building: BuildingData, u: number, v: number): [number, number] {
  const angle = building.rotation ?? 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [building.position[0] + u * cos + v * sin, building.position[1] - u * sin + v * cos];
}

// Heading (yaw) for looking along a direction in site coordinates. Yaw 0
// looks north (-z); positive yaw turns left.
const yawFor = (dx: number, dz: number) => Math.atan2(-dx, -dz);

// Outward direction of a wall, in the room frame.
const OUTWARD: Record<Side, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

// Builds the room for a building, with its door on the wall nearest to
// `from` (where the visitor stands outside).
export function createRoom(building: BuildingData, from: [number, number]): Room {
  const [width, depth] = building.size;
  const halfWidth = width / 2 - WALL;
  const halfDepth = depth / 2 - WALL;
  const { style } = building;

  let height = building.height;
  let ridge: Room["ridge"] = null;
  const bays: Bay[] = [];
  const columns: [number, number][] = [];

  if (style.kind === "hall") {
    ridge = style.ridge === "z" ? "v" : "u";
    // Bays divide the side across the ridges.
    const across = ridge === "v" ? halfWidth : halfDepth;
    const along = ridge === "v" ? halfDepth : halfWidth;
    const bayWidth = (across * 2) / style.bays;
    const rise = gableRise(bayWidth);
    for (let i = 0; i < style.bays; i++) {
      bays.push({ from: -across + i * bayWidth, to: -across + (i + 1) * bayWidth, ridge: height + rise });
    }
    // Columns under each valley, about every 8 m.
    const count = Math.max(1, Math.round((along * 2) / 8));
    const spacing = (along * 2) / count;
    for (let i = 1; i < style.bays; i++) {
      const at = -across + i * bayWidth;
      for (let j = 1; j < count; j++) {
        const step = -along + j * spacing;
        columns.push(ridge === "v" ? [at, step] : [step, at]);
      }
    }
  } else if (style.kind === "office" || style.kind === "courtyard") {
    height = Math.min(height, STOREY);
  } else {
    height = Math.min(height, 3.2);
  }

  // Door on the wall the visitor is nearest to.
  const [u, v] = toRoomFrame(building, from[0], from[1]);
  const side: Side =
    Math.abs(u) - halfWidth > Math.abs(v) - halfDepth ? (u > 0 ? "east" : "west") : v > 0 ? "south" : "north";
  const alongHalf = side === "north" || side === "south" ? halfWidth : halfDepth;
  const along = Math.max(-alongHalf + 2.5, Math.min(alongHalf - 2.5, side === "north" || side === "south" ? u : v));

  const [ou, ov] = OUTWARD[side];
  const wallPoint = (offset: number): [number, number] => {
    const reach = side === "north" || side === "south" ? halfDepth : halfWidth;
    const across = reach + offset;
    return side === "north" || side === "south" ? [along, ov * across] : [ou * across, along];
  };
  const turn = building.rotation ?? 0;
  // Outward direction in site coordinates.
  const outX = ou * Math.cos(turn) + ov * Math.sin(turn);
  const outZ = -ou * Math.sin(turn) + ov * Math.cos(turn);

  // A few metres in from the door, looking into the room.
  const reach = side === "north" || side === "south" ? halfDepth : halfWidth;
  const [sx, sz] = fromRoomFrame(building, ...wallPoint(-Math.min(7.5, reach)));
  const [ex, ez] = fromRoomFrame(building, ...wallPoint(WALL + 3));

  return {
    building,
    halfWidth,
    halfDepth,
    height,
    ridge,
    bays,
    columns,
    door: { side, along },
    spawn: { x: sx, z: sz, yaw: yawFor(-outX, -outZ) },
    exit: { x: ex, z: ez, yaw: yawFor(outX, outZ) },
  };
}

// Height of the roof or ceiling above a point of the room.
export function roofHeightAt(room: Room, u: number, v: number): number {
  if (!room.ridge) return room.height;
  const across = room.ridge === "v" ? u : v;
  const bay = room.bays.find((b) => across >= b.from && across <= b.to) ?? room.bays[0];
  const half = (bay.to - bay.from) / 2;
  const fromRidge = Math.abs(across - (bay.from + half));
  return room.height + (bay.ridge - room.height) * (1 - fromRidge / half);
}
