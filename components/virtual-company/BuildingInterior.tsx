import { memo, useEffect, useMemo } from "react";
import type { Room, Side } from "@/lib/virtual-company/interior";
import { getMaterial } from "./campusMaterials";
import { ModelBuilder, type ModelPart, type Vec3 } from "./meshBuilder";

// The inside of the building being visited, built from its Room. Everything
// faces inward. Hall: epoxy floor with walkway lines, a concrete dado and
// clad walls with a translucent strip under the eaves, steel columns and
// roof trusses under the pitched roofs, roof lights and hanging lamps.
// Office and smaller blocks: tiled floor, plastered walls with windows, a
// ceiling with light panels.

// A polygon facing a given way, whichever order its corners come in.
function face(m: ModelBuilder, material: string, points: Vec3[], toward: Vec3) {
  const [a, b] = points;
  const c = points[points.length - 1];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = normal[0] * toward[0] + normal[1] * toward[1] + normal[2] * toward[2];
  m.polygon(material, dot >= 0 ? points : [...points].reverse());
}

// One wall's inner face as a rectangle between heights y0 and y1 and from
// s0 to s1 along it, `inset` metres into the room.
function wallFace(m: ModelBuilder, room: Room, side: Side, material: string, s0: number, s1: number, y0: number, y1: number, inset = 0) {
  const { halfWidth: hw, halfDepth: hd } = room;
  if (side === "north") m.south(material, s0, s1, y0, y1, -hd + inset);
  else if (side === "south") m.north(material, s0, s1, y0, y1, hd - inset);
  else if (side === "west") m.east(material, s0, s1, y0, y1, -hw + inset);
  else m.west(material, s0, s1, y0, y1, hw - inset);
}

const SIDES: Side[] = ["north", "south", "east", "west"];
const lengthOf = (room: Room, side: Side) => (side === "north" || side === "south" ? room.halfWidth : room.halfDepth);

// Height of the wall at a side: walls under a gable end run up to the ridge.
function wallTop(room: Room, side: Side): number {
  if (!room.ridge) return room.height;
  const gableEnd = room.ridge === "v" ? side === "north" || side === "south" : side === "east" || side === "west";
  return gableEnd ? Math.max(...room.bays.map((bay) => bay.ridge)) : room.height;
}

function addDoor(m: ModelBuilder, room: Room, hall: boolean) {
  const { side, along } = room.door;
  const width = hall ? 5 : 1.8;
  const height = hall ? Math.min(5, room.height - 1) : 2.3;
  wallFace(m, room, side, hall ? "shutter" : "glass", along - width / 2, along + width / 2, 0, height, 0.03);
  // Frame: posts and a header.
  const post = 0.18;
  wallFace(m, room, side, "steel", along - width / 2 - post, along - width / 2, 0, height + post, 0.05);
  wallFace(m, room, side, "steel", along + width / 2, along + width / 2 + post, 0, height + post, 0.05);
  wallFace(m, room, side, "steel", along - width / 2, along + width / 2, height, height + post, 0.05);
  // Exit sign above the door.
  wallFace(m, room, side, "lampGreen", along - 0.4, along + 0.4, height + 0.5, height + 0.8, 0.05);
}

function buildHall(room: Room): ModelBuilder {
  const m = new ModelBuilder();
  const { halfWidth: hw, halfDepth: hd, height, bays } = room;
  const ridgeAlongV = room.ridge === "v";

  // Floor, and a walkway line 1.5 m in from the walls.
  m.top("gloss:#7d968a", -hw, hw, -hd, hd, 0);
  const inset = 1.5;
  const line = 0.12;
  m.top("linePaint", -hw + inset, hw - inset, -hd + inset, -hd + inset + line, 0.01);
  m.top("linePaint", -hw + inset, hw - inset, hd - inset - line, hd - inset, 0.01);
  m.top("linePaint", -hw + inset, -hw + inset + line, -hd + inset, hd - inset, 0.01);
  m.top("linePaint", hw - inset - line, hw - inset, -hd + inset, hd - inset, 0.01);

  // Walls: concrete dado, cladding, and a translucent strip under the eaves
  // on the long sides.
  for (const side of SIDES) {
    const half = lengthOf(room, side);
    const top = wallTop(room, side);
    wallFace(m, room, side, "concrete", -half, half, 0, 1.2);
    if (top > height) {
      wallFace(m, room, side, "cladWhite", -half, half, 1.2, top);
    } else {
      wallFace(m, room, side, "cladWhite", -half, half, 1.2, height - 1.6);
      wallFace(m, room, side, "polycarbonate", -half, half, height - 1.6, height - 0.6);
      wallFace(m, room, side, "cladWhite", -half, half, height - 0.6, height);
    }
  }

  // Roof undersides, trusses, roof lights and lamps, bay by bay. In the code
  // below "across" runs across the ridges and "along" with them.
  const along = ridgeAlongV ? hd : hw;
  const point = (a: number, y: number, l: number): Vec3 => (ridgeAlongV ? [a, y, l] : [l, y, a]);
  const count = Math.max(1, Math.round((along * 2) / 8));
  const spacing = (along * 2) / count;

  for (const bay of bays) {
    const mid = (bay.from + bay.to) / 2;
    const down: Vec3 = [0, -1, 0];
    face(m, "cladWhite", [point(bay.from, height, -along), point(mid, bay.ridge, -along), point(mid, bay.ridge, along), point(bay.from, height, along)], down);
    face(m, "cladWhite", [point(mid, bay.ridge, -along), point(bay.to, height, -along), point(bay.to, height, along), point(mid, bay.ridge, along)], down);

    // Roof light strips on both slopes, every other truss bay.
    const slopeAt = (t: number) => height + (bay.ridge - height) * t - 0.06;
    for (let j = 0; j < count; j += 2) {
      const l0 = -along + j * spacing + spacing * 0.3;
      const l1 = l0 + spacing * 0.4;
      for (const [edge, t0, t1] of [
        [bay.from, 0.35, 0.65],
        [bay.to, 0.35, 0.65],
      ] as const) {
        const a0 = edge + (mid - edge) * t0;
        const a1 = edge + (mid - edge) * t1;
        face(m, "polycarbonate", [point(a0, slopeAt(t0), l0), point(a1, slopeAt(t1), l0), point(a1, slopeAt(t1), l1), point(a0, slopeAt(t0), l1)], down);
      }
    }

    for (let j = 0; j <= count; j++) {
      const l = Math.max(-along + 0.2, Math.min(along - 0.2, -along + j * spacing));
      // Rafters up to the ridge and a tie beam across the bay.
      m.bar("steel", point(bay.from, height - 0.15, l), point(mid, bay.ridge - 0.2, l), 0.24);
      m.bar("steel", point(mid, bay.ridge - 0.2, l), point(bay.to, height - 0.15, l), 0.24);
      m.bar("steel", point(bay.from, height - 0.3, l), point(bay.to, height - 0.3, l), 0.16);
      // Wall columns where a truss meets the outer walls.
      for (const a of [bay.from, bay.to]) {
        if (Math.abs(Math.abs(a) - (ridgeAlongV ? hw : hd)) < 0.01) {
          const inward = a < 0 ? 0.2 : -0.2;
          const [x, , z] = point(a + inward, 0, l);
          m.box("steel", [x, height / 2, z], ridgeAlongV ? [0.4, height, 0.4] : [0.4, height, 0.4]);
        }
      }
      // Hanging lamps between trusses, down the middle of the bay.
      if (j < count) {
        const lampAt = -along + (j + 0.5) * spacing;
        const [x, , z] = point(mid, 0, lampAt);
        const size: Vec3 = ridgeAlongV ? [0.5, 0.15, 1.4] : [1.4, 0.15, 0.5];
        m.box("lamp", [x, height - 0.6, z], size, true);
        m.bar("steel", [x, height - 0.5, z], [x, height + (bay.ridge - height) * 0.9, z], 0.03);
      }
    }
  }

  for (const [u, v] of room.columns) m.box("steel", [u, height / 2, v], [0.45, height, 0.45]);

  addDoor(m, room, true);
  return m;
}

function buildBlock(room: Room): ModelBuilder {
  const m = new ModelBuilder();
  const { halfWidth: hw, halfDepth: hd, height } = room;

  m.top("yard", -hw, hw, -hd, hd, 0);
  m.bottom("white", -hw, hw, -hd, hd, height);

  for (const side of SIDES) {
    const half = lengthOf(room, side);
    wallFace(m, room, side, "render", -half, half, 0, height);
    wallFace(m, room, side, "dark", -half, half, 0, 0.12, 0.01);
    // Windows every 3.5 m, kept clear of the door.
    const count = Math.floor((half * 2) / 3.5);
    for (let i = 0; i < count; i++) {
      const centre = -half + (i + 0.5) * ((half * 2) / count);
      if (side === room.door.side && Math.abs(centre - room.door.along) < 2.5) continue;
      wallFace(m, room, side, "polycarbonate", centre - 0.8, centre + 0.8, 0.9, Math.min(2.4, height - 0.4), 0.02);
      wallFace(m, room, side, "white", centre - 0.85, centre + 0.85, 0.82, 0.9, 0.04);
    }
  }

  // Light panels in a grid on the ceiling.
  for (let u = -hw + 2; u <= hw - 2; u += 4) {
    for (let v = -hd + 2; v <= hd - 2; v += 4) {
      m.bottom("lamp", u - 0.6, u + 0.6, v - 0.6, v + 0.6, height - 0.02);
    }
  }

  addDoor(m, room, false);
  return m;
}

function InteriorParts({ parts }: { parts: ModelPart[] }) {
  useEffect(
    () => () => {
      for (const part of parts) part.geometry.dispose();
    },
    [parts],
  );
  return (
    <>
      {parts.map((part) => (
        <mesh key={part.material} geometry={part.geometry} material={getMaterial(part.material)} dispose={null} />
      ))}
    </>
  );
}

function BuildingInterior({ room }: { room: Room }) {
  const parts = useMemo(() => (room.ridge ? buildHall(room) : buildBlock(room)).build(), [room]);
  const { building } = room;
  return (
    <group position={[building.position[0], 0, building.position[1]]} rotation={[0, building.rotation ?? 0, 0]}>
      <InteriorParts parts={parts} />
    </group>
  );
}

export default memo(BuildingInterior);
