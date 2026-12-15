import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { CanvasTexture, Color, DoubleSide, Object3D, RepeatWrapping, SRGBColorSpace, type InstancedMesh } from "three";
import { BUILDINGS } from "@/lib/virtual-company/buildings";
import {
  DROP_OFF,
  EAST_ENCLAVE,
  ENCLAVE,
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

  // Ground pads for the excluded non-company enclaves (west tree belt + gate
  // canopy, and east tree belt), opening directly out to the public road.
  for (const enclave of [ENCLAVE, EAST_ENCLAVE]) {
    m.top("concrete", enclave.west, enclave.east, enclave.north, PUBLIC_ROAD.z - PUBLIC_ROAD.depth / 2, -0.02);
  }

  // Slim planter strip hugging the east (company-side) face of the west
  // enclave's concrete wall for the yellow bamboo hedge.
  const bx0 = ENCLAVE.east + 0.22;
  const bx1 = ENCLAVE.east + 0.92;
  const bz0 = ENCLAVE.north + 0.35;
  const bz1 = ENCLAVE.south - 0.65;
  m.top("grass", bx0, bx1, bz0, bz1, 0.14);
  m.box("concrete", [bx1, 0.09, (bz0 + bz1) / 2], [0.12, 0.18, bz1 - bz0]);
  m.box("concrete", [(bx0 + bx1) / 2, 0.09, bz0], [bx1 - bx0 + 0.12, 0.18, 0.12]);
  m.box("concrete", [(bx0 + bx1) / 2, 0.09, bz1], [bx1 - bx0 + 0.12, 0.18, 0.12]);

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

  // Every side of the outline; the south front is split around the vehicle
  // gate, the non-company enclave cutout, and the side gate.
  const onFront = (x: number): Point => [x, southFenceZ(x)];
  const onFrontLine = (p: Point) => Math.abs(p[1] - southFenceZ(p[0])) < 0.01;
  for (let i = 0; i < SITE_OUTLINE.length; i++) {
    const from = SITE_OUTLINE[i];
    const to = SITE_OUTLINE[(i + 1) % SITE_OUTLINE.length];
    if (onFrontLine(from) && onFrontLine(to)) {
      if (from[0] > GATE.maxX && to[0] <= GATE.minX + 0.01) {
        run(from, onFront(GATE.maxX));
      } else if (from[0] > SIDE_GATE_ENDS.east && to[0] < SIDE_GATE_ENDS.west) {
        run(from, onFront(SIDE_GATE_ENDS.east));
        run(onFront(SIDE_GATE_ENDS.west), to);
      } else {
        run(from, to);
      }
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
const BAMBOO_YELLOWS = ["#ffffff", "#fff7d6", "#f5e8bc", "#fffbe6", "#f0e1b0"];
const BAMBOO_GREENS = ["#ffffff", "#effae6", "#e2f4d8", "#f5fce8", "#e8f7df"];

// Procedural yellow bamboo culm texture: golden-yellow skin with faint green
// vertical streaks and crisp horizontal bamboo internode rings.
function makeBambooTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#f4d34e";
  c.fillRect(0, 0, 64, 128);
  // Characteristic subtle green vertical stripes of bambu kuning.
  c.fillStyle = "rgba(74, 138, 52, 0.35)";
  c.fillRect(10, 0, 4, 128);
  c.fillRect(36, 0, 3, 128);
  c.fillRect(52, 0, 5, 128);
  // Horizontal internode rings (ruas bambu).
  for (const y of [30, 64, 98, 124]) {
    c.fillStyle = "rgba(86, 74, 24, 0.65)";
    c.fillRect(0, y, 64, 3);
    c.fillStyle = "rgba(255, 246, 185, 0.55)";
    c.fillRect(0, y + 3, 64, 2);
  }
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

// Procedural bamboo leaf spray (daun bambu) on a transparent canvas: slender
// arching twigs with narrow, pointed lanceolate bamboo leaves fanning outward.
function makeBambooLeafTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.clearRect(0, 0, 256, 256);

  // Thin arching bamboo twigs.
  const twigs: [number, number, number, number, number, number][] = [
    [128, 232, 112, 148, 72, 62],
    [128, 232, 134, 132, 136, 36],
    [128, 232, 152, 148, 192, 66],
    [122, 174, 84, 146, 36, 122],
    [136, 170, 178, 142, 222, 116],
  ];
  c.strokeStyle = "#4d7c2f";
  c.lineWidth = 3;
  c.lineCap = "round";
  for (const [x0, y0, cx, cy, x1, y1] of twigs) {
    c.beginPath();
    c.moveTo(x0, y0);
    c.quadraticCurveTo(cx, cy, x1, y1);
    c.stroke();
  }

  // Draws one narrow pointed lanceolate bamboo leaf.
  const leaf = (x: number, y: number, angle: number, len: number, width: number, shade: string) => {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = shade;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(len * 0.36, -width, len, 0);
    c.quadraticCurveTo(len * 0.36, width, 0, 0);
    c.closePath();
    c.fill();
    // Faint pale central midrib vein.
    c.strokeStyle = "rgba(218, 245, 185, 0.45)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(4, 0);
    c.lineTo(len * 0.82, 0);
    c.stroke();
    c.restore();
  };

  // Clusters of radiating pointed bamboo leaves along every twig.
  const sprays: [number, number, number, number][] = [
    [72, 62, -2.35, 1.0],
    [96, 108, -2.15, 0.92],
    [136, 36, -1.55, 1.05],
    [132, 92, -1.6, 0.95],
    [192, 66, -0.78, 1.0],
    [164, 112, -0.95, 0.92],
    [36, 122, -2.75, 0.95],
    [78, 144, -2.55, 0.88],
    [222, 116, -0.35, 0.95],
    [180, 142, -0.55, 0.88],
    [128, 152, -1.55, 0.9],
  ];
  const shades = ["#3f943a", "#52ad4a", "#62bf57", "#347d31", "#49a143"];
  const fanOffsets = [-0.82, -0.45, -0.14, 0.16, 0.48, 0.84];
  sprays.forEach(([x, y, baseAngle, scale], si) => {
    fanOffsets.forEach((offset, li) => {
      const len = (50 + ((si * 13 + li * 17) % 26)) * scale;
      const w = (5.2 + ((si + li) % 3) * 1.1) * scale;
      leaf(x, y, baseAngle + offset, len, w, shades[(si + li) % shades.length]);
    });
  });

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Deterministic generator for the yellow bamboo hedge hugging the east
// (company-side) face of the west enclave's concrete fence.
function buildBambooInstances() {
  let state = 4079;
  const rand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const culms: { x: number; z: number; h: number; r: number; leanX: number; leanZ: number; color: string }[] = [];
  const fronds: { x: number; y: number; z: number; sx: number; sy: number; rx: number; ry: number; rz: number; color: string }[] = [];

  const zStart = ENCLAVE.north + 0.9;
  const zEnd = ENCLAVE.south - 1.2;
  const step = 1.35;
  const clumps = Math.max(1, Math.round((zEnd - zStart) / step));

  for (let i = 0; i <= clumps; i++) {
    const cz = zStart + ((zEnd - zStart) * i) / clumps;
    const baseHeight = 3.9 + rand() * 1.35;
    for (let s = 0; s < 6; s++) {
      const x = ENCLAVE.east + 0.4 + rand() * 0.42;
      const z = cz + (rand() - 0.5) * 0.95;
      const h = baseHeight * (0.78 + rand() * 0.34);
      const r = 0.8 + rand() * 0.4;
      // Gently fan outward (+x, into the company side) so culms stay clear of the wall.
      const leanX = -(0.015 + rand() * 0.065);
      const leanZ = (rand() - 0.5) * 0.1;
      culms.push({ x, z, h, r, leanX, leanZ, color: BAMBOO_YELLOWS[Math.floor(rand() * BAMBOO_YELLOWS.length)] });
    }
    // Crossed/fanned drooping bamboo leaf spray cards along the upper culms.
    for (let f = 0; f < 10; f++) {
      const frac = 0.46 + (f / 9) * 0.56;
      const y = Math.min(5.6, baseHeight * frac + (rand() - 0.35) * 0.4);
      const x = ENCLAVE.east + 0.52 + rand() * 0.58;
      const z = cz + (rand() - 0.5) * 1.2;
      const size = 1.25 + rand() * 0.75;
      fronds.push({
        x,
        y,
        z,
        sx: size,
        sy: size * (0.85 + rand() * 0.25),
        rx: (rand() - 0.5) * 0.55,
        ry: (f * 0.95 + rand() * 0.6) % Math.PI,
        rz: (rand() - 0.5) * 0.35,
        color: BAMBOO_GREENS[Math.floor(rand() * BAMBOO_GREENS.length)],
      });
    }
  }
  return { culms, fronds };
}

const BAMBOO = buildBambooInstances();

// Row of golden-yellow bamboo (bambu kuning) tightly hugging the east
// (company-side) face of the west enclave concrete wall.
function YellowBamboo() {
  const culmRef = useRef<InstancedMesh>(null);
  const frondRef = useRef<InstancedMesh>(null);
  const culmTexture = useMemo(() => makeBambooTexture(), []);
  const leafTexture = useMemo(() => makeBambooLeafTexture(), []);

  useEffect(
    () => () => {
      culmTexture.dispose();
      leafTexture.dispose();
    },
    [culmTexture, leafTexture],
  );

  useLayoutEffect(() => {
    const culmMesh = culmRef.current;
    const frondMesh = frondRef.current;
    if (!culmMesh || !frondMesh) return;

    BAMBOO.culms.forEach((c, index) => {
      dummy.position.set(c.x, 0.12 + c.h / 2, c.z);
      dummy.rotation.set(c.leanZ, 0, c.leanX);
      dummy.scale.set(c.r, c.h, c.r);
      dummy.updateMatrix();
      culmMesh.setMatrixAt(index, dummy.matrix);
      culmMesh.setColorAt(index, tint.set(c.color));
    });
    BAMBOO.fronds.forEach((f, index) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(f.rx, f.ry, f.rz);
      dummy.scale.set(f.sx, f.sy, 1);
      dummy.updateMatrix();
      frondMesh.setMatrixAt(index, dummy.matrix);
      frondMesh.setColorAt(index, tint.set(f.color));
    });
    culmMesh.instanceMatrix.needsUpdate = true;
    frondMesh.instanceMatrix.needsUpdate = true;
    if (culmMesh.instanceColor) culmMesh.instanceColor.needsUpdate = true;
    if (frondMesh.instanceColor) frondMesh.instanceColor.needsUpdate = true;
    culmMesh.computeBoundingSphere();
    frondMesh.computeBoundingSphere();
  }, []);

  return (
    <>
      <instancedMesh ref={culmRef} args={[undefined, undefined, BAMBOO.culms.length]} castShadow receiveShadow>
        <cylinderGeometry args={[0.042, 0.062, 1, 6]} />
        <meshStandardMaterial map={culmTexture} roughness={0.55} metalness={0.05} />
      </instancedMesh>
      <instancedMesh ref={frondRef} args={[undefined, undefined, BAMBOO.fronds.length]} castShadow receiveShadow>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial map={leafTexture} alphaTest={0.4} side={DoubleSide} roughness={0.85} />
      </instancedMesh>
    </>
  );
}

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

// Apron and road markings in front of Buildings C, B and A (matching the front
// reference photo): white loading/parking stall lines along the building fronts,
// a dashed yellow centre line down the road, and a yellow-and-black striped
// kerb along the south edge broken by a white zebra crossing in front of B.
function addFrontRowMarkings(m: ModelBuilder) {
  const c = BUILDINGS.find((b) => b.id === "factory-c");
  const b = BUILDINGS.find((b) => b.id === "factory-b");
  const a = BUILDINGS.find((b) => b.id === "factory-a");
  if (!c || !b || !a) return;

  const frontRoad = ROADS[0];
  const roadNorthZ = frontRoad.z - frontRoad.depth / 2;
  const roadSouthZ = frontRoad.z + frontRoad.depth / 2;
  const xMin = c.position[0] - c.size[0] / 2;
  const xMax = a.position[0] + a.size[0] / 2;

  // White parking / loading bay lines along the front apron of C, B and A.
  const bayZ0 = roadNorthZ + 0.15;
  const bayZ1 = bayZ0 + 4.1;
  for (let x = xMin + 1.2; x <= xMax - 1; x += 4.2) {
    m.top("roadPaint", x - 0.06, x + 0.06, bayZ0, bayZ1, 0.032);
  }

  // Yellow dashed centre line down the front yard road.
  const midZ = (roadNorthZ + roadSouthZ) / 2;
  for (let x = xMin; x < xMax - 1.5; x += 4.8) {
    m.top("linePaint", x, Math.min(x + 2.7, xMax), midZ - 0.09, midZ + 0.09, 0.035);
  }

  // Yellow-and-black striped kerb along the south edge of the road, broken by
  // a wide white zebra crossing centred in front of Building B.
  const crossWest = b.position[0] - b.size[0] * 0.44;
  const crossEast = b.position[0] + b.size[0] * 0.44;
  const kerbZ = roadSouthZ - 0.12;
  const kerbRun = (fromX: number, toX: number) => {
    const length = toX - fromX;
    const blocks = Math.max(1, Math.round(length / 1.2));
    const step = length / blocks;
    for (let i = 0; i < blocks; i++) {
      const cx = fromX + (i + 0.5) * step;
      m.box(i % 2 === 0 ? "yellow" : "curbBlack", [cx, 0.12, kerbZ], [step, 0.24, 0.42]);
    }
  };
  // Leave an opening across the north-south asphalt road beside the yellow
  // bamboo hedge so vehicles can turn cleanly onto the front yard road.
  kerbRun(xMin, ENCLAVE.east + 0.92);
  kerbRun(GATE.maxX + 0.08, crossWest);
  kerbRun(crossEast, xMax);

  // White zebra crossing bars right between the two kerb runs.
  for (let x = crossWest + 0.45; x < crossEast - 0.55; x += 1.1) {
    m.top("roadPaint", x, x + 0.55, kerbZ - 0.9, kerbZ + 0.9, 0.036);
  }
}

// Ground, roads, fence and trees. Everything except the
// trees is merged into a few meshes; nothing here changes after mount.
function CampusEnvironment() {
  const parts = useMemo(() => {
    const m = new ModelBuilder();
    addGround(m);
    addFrontRowMarkings(m);
    addFence(m);
    addMonument(m);
    addParking(m);
    return m.build();
  }, []);

  return (
    <>
      <ModelParts parts={parts} casts={castsShadow} />
      <Trees />
      <YellowBamboo />
      <GateSigns />
    </>
  );
}

export default memo(CampusEnvironment);
