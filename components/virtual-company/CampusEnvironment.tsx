import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { Color, Object3D, type InstancedMesh } from "three";
import {
  DROP_OFF,
  FIELDS,
  GATE,
  LAWNS,
  PARKING_COURT,
  PARKING_CROSSINGS,
  PARKING_MARKS,
  PARKING_OPENINGS,
  PARKING_OUTLINE,
  PARKING_PAVING,
  PAVEMENTS,
  PUBLIC_ROAD,
  ROADS,
  SITE_OUTLINE,
  TREES,
  rectCorners,
  southFenceZ,
  type Point,
  type Rect,
} from "@/lib/virtual-company/siteLayout";
import { ModelParts } from "./CampusBuilding";
import GateSigns, { SIDE_GATE_ENDS, addMonument, addSideGate } from "./FrontGate";

// Flat ground surfaces: they receive shadows but cannot cast one onto
// anything, so they are left out of the shadow pass.
const GROUND = new Set(["farmland", "publicRoad", "roadPaint", "linePaint", "concrete", "yard", "grass", "asphalt", "courtOrange", "courtBlue"]);
const castsShadow = (material: string) => !GROUND.has(material) && !material.startsWith("#");
import { ModelBuilder } from "./meshBuilder";

const bounds = (r: Rect) => ({
  x0: r.x - r.width / 2,
  x1: r.x + r.width / 2,
  z0: r.z - r.depth / 2,
  z1: r.z + r.depth / 2,
});

// A flat rectangle, turned or not, at height y.
function flatRect(m: ModelBuilder, material: string, r: Rect, y: number) {
  m.floor(material, rectCorners(r), y);
}

function addGround(m: ModelBuilder) {
  // Farmland to the horizon, with the fields from the aerial photo on top.
  m.top("farmland", -1400, 1400, -1400, 1400, -0.3);
  for (const field of FIELDS) {
    const { x0, x1, z0, z1 } = bounds(field);
    m.top(field.color, x0, x1, z0, z1, -0.18);
  }

  // Public road along the south fence, with a dashed centre line, and the
  // pavement between it and the fence.
  const road = bounds(PUBLIC_ROAD);
  m.top("publicRoad", road.x0, road.x1, road.z0, road.z1, -0.06);
  for (let x = road.x0 + 4; x < road.x1; x += 12) {
    m.top("roadPaint", x, x + 5, PUBLIC_ROAD.z - 0.1, PUBLIC_ROAD.z + 0.1, -0.04);
  }
  for (const pavement of PAVEMENTS) {
    const { x0, x1, z0, z1 } = bounds(pavement);
    m.top("concrete", x0, x1, z0, z1, 0.06);
    m.box("render", [pavement.x, 0.07, z1], [pavement.width, 0.14, 0.25]);
  }

  // Concrete yard over the whole fenced site.
  m.floor("yard", SITE_OUTLINE, 0);

  for (const lawn of LAWNS) {
    const { x0, x1, z0, z1 } = bounds(lawn);
    m.top("grass", x0, x1, z0, z1, 0.1);
    // Kerb around the grass.
    m.box("concrete", [lawn.x, 0.08, z0], [lawn.width + 0.3, 0.16, 0.3]);
    m.box("concrete", [lawn.x, 0.08, z1], [lawn.width + 0.3, 0.16, 0.3]);
    m.box("concrete", [x0, 0.08, lawn.z], [0.3, 0.16, lawn.depth]);
    m.box("concrete", [x1, 0.08, lawn.z], [0.3, 0.16, lawn.depth]);
  }

  for (const lane of ROADS) {
    flatRect(m, "asphalt", lane, 0.02);
    // Edge lines along the two long sides, 15 cm in from the edge.
    const alongWidth = lane.width > lane.depth;
    const length = alongWidth ? lane.width : lane.depth;
    const cos = Math.cos(lane.rotation ?? 0);
    const sin = Math.sin(lane.rotation ?? 0);
    for (const side of [-1, 1]) {
      const offset = side * ((alongWidth ? lane.depth : lane.width) / 2 - 0.21);
      // Offset across the lane, in the lane's own frame, then into the site.
      const [u, v] = alongWidth ? [0, offset] : [offset, 0];
      flatRect(m, "roadPaint", {
        x: lane.x + u * cos + v * sin,
        z: lane.z - u * sin + v * cos,
        width: alongWidth ? length : 0.12,
        depth: alongWidth ? 0.12 : length,
        rotation: lane.rotation,
      }, 0.03);
    }
  }

  // Drop-off: a half ring of road round a half-round lawn, on the north
  // side of the front road.
  const steps = 16;
  const arc = (radius: number) =>
    Array.from({ length: steps + 1 }, (_, i): Point => {
      const angle = Math.PI + (Math.PI * i) / steps;
      return [DROP_OFF.x + radius * Math.cos(angle), DROP_OFF.z + radius * Math.sin(angle)];
    });
  m.floor("asphalt", [...arc(DROP_OFF.outer), ...arc(DROP_OFF.inner).reverse()], 0.025);
  m.floor("grass", arc(DROP_OFF.inner), 0.1);
  m.wall("concrete", ...edge(arc(DROP_OFF.inner)), 0, 0.16, 0.25);
}

// First and last point of a polyline, for a kerb across its ends.
const edge = (points: Point[]): [Point, Point] => [points[0], points[points.length - 1]];

// Boundary wall, as in the street photo: precast concrete panels between
// pilasters about every 3.6 m, a cap beam with a moulded band below it, on a
// rubble-stone footing, with barbed wire on posts leaning outward on top.
function addFence(m: ModelBuilder) {
  const footing = 0.45;
  const top = 2.3;
  const cap = 0.15;
  const spacing = 3.6;
  const wireRise = 0.6;
  const wireLean = 0.3;

  // A pilaster or gate pier, square to the wall direction.
  const pier = (at: Point, dir: Point, size: number, tall: number) => {
    const a: Point = [at[0] - dir[0] * size / 2, at[1] - dir[1] * size / 2];
    const b: Point = [at[0] + dir[0] * size / 2, at[1] + dir[1] * size / 2];
    m.wall("rubble", a, b, 0, footing, size + 0.12);
    m.wall("wallConcrete", a, b, footing, tall, size);
    m.wall("wallConcrete", a, b, tall, tall + 0.1, size + 0.08);
  };

  // One straight run in any direction. `outward` is the side away from the
  // site, which the barbed wire leans over.
  const run = (from: Point, to: Point) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length < 0.5) return;
    const dir: Point = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    // The outline goes clockwise seen from above, so outside is on the left.
    const out: Point = [dir[1], -dir[0]];

    m.wall("rubble", from, to, 0, footing, 0.42);
    m.wall("wallConcrete", from, to, footing, top, 0.15);
    m.wall("wallConcrete", from, to, top - 0.42, top - 0.34, 0.2);
    m.wall("wallConcrete", from, to, top, top + cap, 0.24);

    const posts = Math.max(1, Math.round(length / spacing));
    for (let k = 0; k <= posts; k++) {
      const t = k / posts;
      const at: Point = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
      pier(at, dir, 0.3, top + cap);
      // Leaning wire post on every pilaster.
      m.bar(
        "wire",
        [at[0], top + cap, at[1]],
        [at[0] + out[0] * wireLean, top + cap + wireRise, at[1] + out[1] * wireLean],
        0.05,
      );
    }
    // Three strands of barbed wire along the post line.
    for (const f of [0.35, 0.68, 1]) {
      const ox = out[0] * wireLean * f;
      const oz = out[1] * wireLean * f;
      const y = top + cap + wireRise * f;
      m.bar("wire", [from[0] + ox, y, from[1] + oz], [to[0] + ox, y, to[1] + oz], 0.02);
    }
  };

  // Every side of the outline; the south side (from the south-east corner
  // to the south-west one) has the vehicle gate and the side gate.
  const onFront = (x: number): Point => [x, southFenceZ(x)];
  for (let i = 0; i < SITE_OUTLINE.length; i++) {
    const from = SITE_OUTLINE[i];
    const to = SITE_OUTLINE[(i + 1) % SITE_OUTLINE.length];
    const isFront = from[0] > GATE.maxX && to[0] < SIDE_GATE_ENDS.west && Math.abs(from[1] - southFenceZ(from[0])) < 0.01 && Math.abs(to[1] - southFenceZ(to[0])) < 0.01;
    if (isFront) {
      run(from, onFront(GATE.maxX));
      run(onFront(GATE.minX), onFront(SIDE_GATE_ENDS.east));
      run(onFront(SIDE_GATE_ENDS.west), to);
    } else {
      run(from, to);
    }
  }

  // Vehicle gate: concrete piers and a closed steel railing leaf.
  const front: Point = [1, 0];
  for (const x of [GATE.minX, GATE.maxX]) pier(onFront(x), front, 0.7, top + 0.4);
  const leafFrom = onFront(GATE.minX + 0.35);
  const leafTo = onFront(GATE.maxX - 0.35);
  m.polygon("railing", [
    [leafFrom[0], 0.1, leafFrom[1]],
    [leafTo[0], 0.1, leafTo[1]],
    [leafTo[0], top, leafTo[1]],
    [leafFrom[0], top, leafFrom[1]],
  ]);
  m.wall("dark", leafFrom, leafTo, top - 0.06, top + 0.04, 0.08);
  m.wall("dark", leafFrom, leafTo, 0.05, 0.15, 0.08);

  // Side gate: brick wings and open leaves (see FrontGate).
  addSideGate(m);
}

// Ground of the parking compound across the road (its sheds are buildings):
// lawn inside the boundary, paving, crossings, the basketball court and the
// low blue-and-white kerb wall round it. Roads are drawn with the others.
function addParking(m: ModelBuilder) {
  m.floor("grass", PARKING_OUTLINE, 0.005);
  for (const paving of PARKING_PAVING) m.floor("yard", paving, 0.015);

  // Zebra crossings: bars along the central road, stepping across it; and
  // bars along the public road, stepping across that.
  const central = bounds(PARKING_CROSSINGS.central);
  for (let x = central.x0 + 0.2; x < central.x1 - 0.3; x += 0.9) m.top("roadPaint", x, x + 0.45, central.z0, central.z1, 0.035);
  const across = bounds(PARKING_CROSSINGS.publicRoad);
  for (let z = across.z0 + 0.2; z < across.z1 - 0.3; z += 0.9) m.top("roadPaint", across.x0, across.x1, z, z + 0.45, -0.04);

  for (const mark of PARKING_MARKS) {
    const { x0, x1, z0, z1 } = bounds(mark);
    m.top("roadPaint", x0, x1, z0, z1, 0.03);
  }

  // Court: blue surround, orange playing area, white lines.
  const court = bounds(PARKING_COURT);
  m.top("courtBlue", court.x0, court.x1, court.z0, court.z1, 0.025);
  const inset = 0.6;
  m.top("courtOrange", court.x0 + inset, court.x1 - inset, court.z0 + inset * 1.5, court.z1 - inset * 1.5, 0.03);
  const line = 0.06;
  const [cx0, cx1, cz0, cz1] = [court.x0 + inset, court.x1 - inset, court.z0 + inset * 1.5, court.z1 - inset * 1.5];
  m.top("roadPaint", cx0, cx1, cz0, cz0 + line, 0.035);
  m.top("roadPaint", cx0, cx1, cz1 - line, cz1, 0.035);
  m.top("roadPaint", cx0, cx0 + line, cz0, cz1, 0.035);
  m.top("roadPaint", cx1 - line, cx1, cz0, cz1, 0.035);
  m.top("roadPaint", cx0, cx1, PARKING_COURT.z - line / 2, PARKING_COURT.z + line / 2, 0.035);
  const steps = 24;
  const radius = Math.min(cx1 - cx0, cz1 - cz0) * 0.18;
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI * 2;
    const a1 = ((i + 1) / steps) * Math.PI * 2;
    const at = (r: number, a: number): [number, number, number] => [PARKING_COURT.x + r * Math.cos(a), 0.035, PARKING_COURT.z + r * Math.sin(a)];
    m.polygon("roadPaint", [at(radius - line, a1), at(radius, a1), at(radius, a0), at(radius - line, a0)]);
  }

  // Kerb wall in metre-long blocks, blue and white in turn.
  for (let i = 0; i < PARKING_OUTLINE.length; i++) {
    if (PARKING_OPENINGS.has(i)) continue;
    const from = PARKING_OUTLINE[i];
    const to = PARKING_OUTLINE[(i + 1) % PARKING_OUTLINE.length];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const blocks = Math.max(1, Math.round(length));
    for (let b = 0; b < blocks; b++) {
      const t0 = b / blocks;
      const t1 = (b + 1) / blocks;
      const a: Point = [from[0] + (to[0] - from[0]) * t0, from[1] + (to[1] - from[1]) * t0];
      const c: Point = [from[0] + (to[0] - from[0]) * t1, from[1] + (to[1] - from[1]) * t1];
      m.wall(b % 2 ? "white" : "gateBlue", a, c, 0, 0.5, 0.2);
    }
  }
}

const dummy = new Object3D();
const tint = new Color();
const LEAF_GREENS = ["#4f9a52", "#5aa85c", "#468c4a", "#63b066"];

// All the trees as two instanced meshes: trunks, and two leaf clumps each.
function Trees() {
  const trunks = useRef<InstancedMesh>(null);
  const leaves = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const trunkMesh = trunks.current;
    const leafMesh = leaves.current;
    if (!trunkMesh || !leafMesh) return;

    TREES.forEach((tree, index) => {
      dummy.rotation.set(0, index * 1.7, 0);
      dummy.position.set(tree.x, 1.7 * tree.scale, tree.z);
      dummy.scale.setScalar(tree.scale);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(index, dummy.matrix);

      // A broad lower clump and a smaller one offset above it.
      dummy.position.set(tree.x, 5 * tree.scale, tree.z);
      dummy.scale.set(2.7 * tree.scale, 2.3 * tree.scale, 2.7 * tree.scale);
      dummy.updateMatrix();
      leafMesh.setMatrixAt(index * 2, dummy.matrix);
      leafMesh.setColorAt(index * 2, tint.set(LEAF_GREENS[index % LEAF_GREENS.length]));

      dummy.position.set(tree.x + Math.cos(index) * tree.scale, 6.9 * tree.scale, tree.z + Math.sin(index) * tree.scale);
      dummy.scale.setScalar(1.8 * tree.scale);
      dummy.updateMatrix();
      leafMesh.setMatrixAt(index * 2 + 1, dummy.matrix);
      leafMesh.setColorAt(index * 2 + 1, tint.set(LEAF_GREENS[(index + 2) % LEAF_GREENS.length]));
    });
    trunkMesh.instanceMatrix.needsUpdate = true;
    leafMesh.instanceMatrix.needsUpdate = true;
    if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
    trunkMesh.computeBoundingSphere();
    leafMesh.computeBoundingSphere();
  }, []);

  return (
    <>
      <instancedMesh ref={trunks} args={[undefined, undefined, TREES.length]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.32, 3.4, 7]} />
        <meshStandardMaterial color="#6b4f37" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[undefined, undefined, TREES.length * 2]} castShadow receiveShadow>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={1} flatShading />
      </instancedMesh>
    </>
  );
}

// Ground, roads, fence and trees. Everything except the
// trees is merged into a few meshes; nothing here changes after mount.
function CampusEnvironment() {
  const parts = useMemo(() => {
    const m = new ModelBuilder();
    addGround(m);
    addFence(m);
    addMonument(m);
    addParking(m);
    return m.build();
  }, []);

  return (
    <>
      <ModelParts parts={parts} casts={castsShadow} />
      <Trees />
      <GateSigns />
    </>
  );
}

export default memo(CampusEnvironment);
