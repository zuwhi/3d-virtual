import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { CanvasTexture, DoubleSide, Object3D, SRGBColorSpace, type InstancedMesh } from "three";
import { DRIVE, MEDIAN, MONUMENT, SIDE_GATE, southFenceZ, type Point } from "@/lib/virtual-company/siteLayout";
import type { ModelBuilder, Vec3 } from "./meshBuilder";

// The side gate and the monument, after the entrance photo: a wide opening
// between two brick wings with lamp globes on their piers and signboards,
// blue gate leaves standing open, and up the drive the monument: three
// slender white posts carrying the company sign, on a round island. The solid parts are built into the
// environment's merged meshes (addSideGate, addMonument); the signs and the
// glowing globes are drawn by <GateSigns>.

const FENCE_Z = southFenceZ((SIDE_GATE.minX + SIDE_GATE.maxX) / 2);
const WING_THICKNESS = 0.45;
// Outer face of the wings, where the signs hang.
const FACE_Z = FENCE_Z + WING_THICKNESS / 2;

const LEFT = { from: SIDE_GATE.minX - SIDE_GATE.leftWing, to: SIDE_GATE.minX, wall: 2.9, pier: 3.3 };
const RIGHT = { from: SIDE_GATE.maxX, to: SIDE_GATE.maxX + SIDE_GATE.rightWing, wall: 3.3, pier: 3.9 };
const PIER = 0.7;

// Piers of each wing: at both ends and one dividing it.
const leftPiers = [LEFT.from + PIER / 2, (LEFT.from + LEFT.to) / 2, LEFT.to - PIER / 2];
const rightPiers = [RIGHT.from + PIER / 2, RIGHT.from + 4.1, RIGHT.to - PIER / 2];
const GLOBE_RADIUS = 0.27;
const globes: Vec3[] = [
  ...leftPiers.map((x): Vec3 => [x, LEFT.pier + 0.22 + GLOBE_RADIUS, FENCE_Z]),
  ...rightPiers.map((x): Vec3 => [x, RIGHT.pier + 0.22 + GLOBE_RADIUS, FENCE_Z]),
];

// Fence wall ends either side of the side gate, for the fence runs.
export const SIDE_GATE_ENDS = { west: LEFT.from, east: RIGHT.to };

function addWing(m: ModelBuilder, wing: typeof LEFT, piers: number[]) {
  const mid = (wing.from + wing.to) / 2;
  const length = wing.to - wing.from;
  m.box("brick", [mid, wing.wall / 2, FENCE_Z], [length, wing.wall, WING_THICKNESS]);
  m.box("render", [mid, wing.wall + 0.05, FENCE_Z], [length, 0.1, WING_THICKNESS + 0.1]);
  for (const x of piers) {
    m.box("brick", [x, wing.pier / 2, FENCE_Z], [PIER, wing.pier, PIER]);
    m.box("render", [x, wing.pier + 0.06, FENCE_Z], [PIER + 0.15, 0.12, PIER + 0.15]);
    // Lamp holder under the globe.
    m.box("white", [x, wing.pier + 0.17, FENCE_Z], [0.16, 0.1, 0.16]);
  }
}

// One gate leaf standing open into the site from its hinge at x: blue
// vertical bars between rails.
function addLeaf(m: ModelBuilder, x: number) {
  const z0 = FENCE_Z - 0.25;
  const length = 2.4;
  const zc = z0 - length / 2;
  for (const y of [0.15, 1.15, 2.15]) m.box("gateBlue", [x, y, zc], [0.07, 0.07, length]);
  for (const z of [z0, z0 - length]) m.box("gateBlue", [x, 1.15, z], [0.08, 2.1, 0.08]);
  for (let z = z0 - 0.16; z > z0 - length + 0.08; z -= 0.16) m.box("gateBlue", [x, 1.15, z], [0.04, 2.0, 0.04]);
}

// A flat ring painted on the ground, from `inner` to `outer` radius.
function paintRing(m: ModelBuilder, cx: number, cz: number, inner: number, outer: number, y: number) {
  const steps = 40;
  const at = (r: number, a: number): Vec3 => [cx + r * Math.cos(a), y, cz + r * Math.sin(a)];
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI * 2;
    const a1 = ((i + 1) / steps) * Math.PI * 2;
    m.polygon("roadPaint", [at(inner, a1), at(outer, a1), at(outer, a0), at(inner, a0)]);
  }
}

export function addSideGate(m: ModelBuilder) {
  addWing(m, LEFT, leftPiers);
  addWing(m, RIGHT, rightPiers);
  // Pedestrian door in the right wing, beside the big sign.
  const doorX = (rightPiers[1] + rightPiers[2]) / 2;
  m.box("dark", [doorX, 1.15, FACE_Z + 0.01], [1.15, 2.3, 0.04]);
  m.box("gateBlue", [doorX, 1.1, FACE_Z + 0.04], [1.0, 2.15, 0.04]);

  addLeaf(m, SIDE_GATE.minX + 0.12);
  addLeaf(m, SIDE_GATE.maxX - 0.12);

  // White stripes across the drive just inside the gate.
  for (let i = 0; i < 5; i++) {
    const z = FENCE_Z - 3.4 - i * 0.8;
    m.top("roadPaint", SIDE_GATE.minX + 0.4, SIDE_GATE.maxX - 0.4, z - 0.2, z + 0.2, 0.035);
  }
}

// The monument, as in the photo of the drive: three slender white posts
// standing apart, with the sign box across them two thirds of the way up.
const POST = { width: 0.65, depth: 0.5, spacing: 0.92, height: 15.5 };
const SIGN = { y: 10.4, width: 4.0, height: 2.05, depth: 0.9 };
// Island kerb top, the posts stand on it.
const ISLAND_TOP = 0.22;

// Alternating blue and white kerb blocks, as painted round the island and
// along the median.
const kerbColour = (i: number) => (i % 2 ? "white" : "gateBlue");

export function addMonument(m: ModelBuilder) {
  const { x, z, island } = MONUMENT;

  // Round island with a painted kerb.
  const steps = 28;
  const circle = (r: number) =>
    Array.from({ length: steps }, (_, i): Point => {
      const a = (i / steps) * Math.PI * 2;
      return [x + r * Math.cos(a), z + r * Math.sin(a)];
    });
  m.floor("concrete", circle(island - 0.12), ISLAND_TOP - 0.01);
  const ring = circle(island);
  ring.forEach((point, i) => m.wall(kerbColour(i), point, ring[(i + 1) % steps], 0, ISLAND_TOP, 0.25));
  // White line painted round its foot.
  paintRing(m, x, z, island + 0.12, island + 0.3, 0.035);

  // Three posts and the sign box.
  for (const dx of [-POST.spacing, 0, POST.spacing]) {
    m.box("white", [x + dx, ISLAND_TOP + POST.height / 2, z], [POST.width, POST.height, POST.depth]);
  }
  m.box("white", [x, SIGN.y, z], [SIGN.width, SIGN.height, SIGN.depth], true);
  m.box("steel", [x, SIGN.y, z], [SIGN.width + 0.06, SIGN.height + 0.06, SIGN.depth - 0.1], true);

  // Pole for the traffic signs, in front of the posts.
  m.box("steel", [x + 0.2, ISLAND_TOP + 1.3, z + 1.3], [0.07, 2.6, 0.07]);

  // Zebra crossings either side of the island, right across both lanes.
  for (let px = DRIVE.west + 0.6; px < DRIVE.east - 0.5; px += 0.95) {
    if (Math.abs(px + 0.225 - x) < island + 0.5) continue;
    m.top("roadPaint", px, px + 0.45, z - 1.6, z + 1.6, 0.035);
  }
  // Stop lines just behind the crossings, and dashed lane lines up the
  // middle of each carriageway.
  for (const [x0, x1] of [[DRIVE.west + 0.3, x - island - 0.3], [x + island + 0.3, DRIVE.east - 0.3]]) {
    m.top("roadPaint", x0, x1, z - 2.4, z - 2.15, 0.035);
    const lane = (x0 + x1) / 2;
    for (let lz = z - 5; lz > MEDIAN.z0 - 5; lz -= 6) m.top("roadPaint", lane - 0.07, lane + 0.07, lz - 3, lz, 0.035);
  }

  // Planted median behind it, with a painted kerb either side.
  const length = MEDIAN.z1 - MEDIAN.z0;
  const mid = MEDIAN.z0 + length / 2;
  m.box("concrete", [MEDIAN.x, 0.09, mid], [MEDIAN.width, 0.18, length]);
  m.top("grass", MEDIAN.x - MEDIAN.width / 2 + 0.2, MEDIAN.x + MEDIAN.width / 2 - 0.2, MEDIAN.z0, MEDIAN.z1, 0.185);
  for (let i = 0; i < Math.floor(length); i++) {
    for (const side of [-1, 1]) {
      m.box(kerbColour(i), [MEDIAN.x + side * (MEDIAN.width / 2 - 0.1), 0.11, MEDIAN.z0 + i + 0.5], [0.2, 0.22, 1]);
    }
  }
}

// ------------------------------------------------------------------ signs

interface Line {
  text: string;
  // Share of the canvas height for the text size.
  size: number;
  color: string;
  italic?: boolean;
}

const PX_PER_METRE = 256;
const FONT = "Arial, Helvetica, sans-serif";
const CJK_FONT = "'Microsoft YaHei', 'Noto Sans CJK SC', 'PingFang SC', sans-serif";

// A sign face painted on a canvas: background, an edge, and centred lines.
function signTexture(width: number, height: number, background: string, edge: string | null, lines: Line[], radius = 0) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * PX_PER_METRE);
  canvas.height = Math.round(height * PX_PER_METRE);
  const context = canvas.getContext("2d")!;
  const w = canvas.width;
  const h = canvas.height;
  const r = radius * PX_PER_METRE;
  context.fillStyle = edge ?? background;
  context.beginPath();
  context.roundRect(0, 0, w, h, r);
  context.fill();
  const inset = edge ? Math.max(4, h * 0.035) : 0;
  context.fillStyle = background;
  context.beginPath();
  context.roundRect(inset, inset, w - inset * 2, h - inset * 2, Math.max(0, r - inset));
  context.fill();

  const total = lines.reduce((sum, line) => sum + line.size, 0);
  let y = (h - total * h * 1.12) / 2;
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (const line of lines) {
    const size = line.size * h;
    const cjk = /[　-鿿]/.test(line.text);
    context.font = `${line.italic ? "italic " : ""}bold ${size}px ${cjk ? CJK_FONT : FONT}`;
    context.fillStyle = line.color;
    // Shrinks a line that would run past the edges.
    const measured = context.measureText(line.text).width;
    const room = w * 0.88;
    context.save();
    context.translate(w / 2, y + size * 0.56);
    if (measured > room) context.scale(room / measured, 1);
    // A stroke in the same colour thickens the letters, like painted sign
    // lettering.
    context.strokeStyle = line.color;
    context.lineWidth = size * 0.05;
    context.lineJoin = "round";
    context.strokeText(line.text, 0, 0);
    context.fillText(line.text, 0, 0);
    context.restore();
    y += size * 1.12;
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

interface Sign {
  key: string;
  width: number;
  height: number;
  position: Vec3;
  // Turned to face north (the back of the monument).
  back?: boolean;
  // Cut out round (traffic signs), seen from both sides.
  round?: boolean;
  make: () => CanvasTexture;
}

const leftSignX = (leftPiers[1] + leftPiers[2]) / 2;
const rightSignX = (rightPiers[0] + rightPiers[1]) / 2;
const monumentSign = () =>
  signTexture(SIGN.width, SIGN.height, "#ffffff", "#d1d5db", [
    { text: "HWASEUNG", size: 0.3, color: "#1d4fb8", italic: true },
    { text: "HWI", size: 0.24, color: "#374151" },
  ]);

// Round traffic sign on a transparent background.
function roadSign(kind: "speed" | "noEntry" | "keepLeft") {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext("2d")!;
  const centre = size / 2;
  const disc = (r: number, colour: string) => {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(centre, centre, r, 0, Math.PI * 2);
    c.fill();
  };
  disc(centre - 2, "#f8fafc");
  if (kind === "speed") {
    disc(centre - 10, "#dc2626");
    disc(centre - 40, "#ffffff");
    c.fillStyle = "#111827";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `bold 110px ${FONT}`;
    c.fillText("15", centre, centre + 12);
    c.font = `bold 30px ${FONT}`;
    c.fillText("Max", centre, centre - 62);
  } else if (kind === "noEntry") {
    disc(centre - 10, "#dc2626");
    c.fillStyle = "#ffffff";
    c.fillRect(centre - 80, centre - 20, 160, 40);
  } else {
    disc(centre - 10, "#1d6fd0");
    c.strokeStyle = "#ffffff";
    c.fillStyle = "#ffffff";
    c.lineWidth = 26;
    c.beginPath();
    c.moveTo(centre + 50, centre - 50);
    c.lineTo(centre - 25, centre + 25);
    c.stroke();
    c.beginPath();
    c.moveTo(centre - 60, centre + 60);
    c.lineTo(centre - 60, centre - 5);
    c.lineTo(centre + 5, centre + 60);
    c.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const SIGNS: Sign[] = [
  {
    key: "pergudangan",
    width: 1.7,
    height: 1.5,
    position: [leftSignX, 1.75, FACE_Z + 0.02],
    make: () =>
      signTexture(1.7, 1.5, "#ffffff", "#9ca3af", [
        { text: "PERGUDANGAN", size: 0.17, color: "#1d4fb8" },
        { text: "HWI", size: 0.26, color: "#111827" },
      ]),
  },
  {
    key: "info",
    width: 0.6,
    height: 0.8,
    position: [(leftPiers[0] + leftPiers[1]) / 2, 1.75, FACE_Z + 0.02],
    make: () =>
      signTexture(0.6, 0.8, "#1d6fd0", "#e5e7eb", [
        { text: "PT HWASEUNG", size: 0.09, color: "#ffffff" },
        { text: "INDONESIA", size: 0.09, color: "#ffffff" },
        { text: "Area Pergudangan", size: 0.07, color: "#dbeafe" },
      ]),
  },
  {
    key: "kebersamaan",
    width: 2.7,
    height: 2.3,
    position: [rightSignX, 1.75, FACE_Z + 0.02],
    make: () =>
      signTexture(2.7, 2.3, "#ffffff", "#9ca3af", [
        { text: "Kebersamaan", size: 0.15, color: "#111827" },
        { text: "倉 庫", size: 0.22, color: "#111827" },
        { text: "Togetherness", size: 0.15, color: "#111827" },
      ]),
  },
  {
    key: "jepara",
    width: 2.0,
    height: 0.5,
    position: [rightSignX, RIGHT.wall + 0.35, FENCE_Z + 0.12],
    make: () => signTexture(2.0, 0.5, "#ffffff", "#1f2937", [{ text: "HWI JEPARA", size: 0.5, color: "#111827" }], 0.25),
  },
  { key: "monument-front", width: SIGN.width, height: SIGN.height, position: [MONUMENT.x, SIGN.y, MONUMENT.z + SIGN.depth / 2 + 0.01], make: monumentSign },
  { key: "monument-back", width: SIGN.width, height: SIGN.height, position: [MONUMENT.x, SIGN.y, MONUMENT.z - SIGN.depth / 2 - 0.01], back: true, make: monumentSign },
  { key: "speed", width: 0.55, height: 0.55, position: [MONUMENT.x + 0.2, ISLAND_TOP + 2.45, MONUMENT.z + 1.35], round: true, make: () => roadSign("speed") },
  { key: "keep-left", width: 0.45, height: 0.45, position: [MONUMENT.x - 0.12, ISLAND_TOP + 1.85, MONUMENT.z + 1.35], round: true, make: () => roadSign("keepLeft") },
  { key: "no-entry", width: 0.45, height: 0.45, position: [MONUMENT.x + 0.52, ISLAND_TOP + 1.85, MONUMENT.z + 1.35], round: true, make: () => roadSign("noEntry") },
];

const dummy = new Object3D();

// The painted signs and the lamp globes on the gate piers.
function GateSigns() {
  const textures = useMemo(() => SIGNS.map((sign) => sign.make()), []);
  useEffect(() => () => textures.forEach((texture) => texture.dispose()), [textures]);

  const lamps = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = lamps.current;
    if (!mesh) return;
    globes.forEach((position, index) => {
      dummy.position.set(...position);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);

  return (
    <>
      {SIGNS.map((sign, index) => (
        <mesh key={sign.key} position={sign.position} rotation={[0, sign.back ? Math.PI : 0, 0]} receiveShadow>
          <planeGeometry args={[sign.width, sign.height]} />
          {sign.round ? (
            <meshStandardMaterial map={textures[index]} roughness={0.5} alphaTest={0.5} side={DoubleSide} />
          ) : (
            <meshStandardMaterial map={textures[index]} roughness={0.55} polygonOffset polygonOffsetFactor={-2} />
          )}
        </mesh>
      ))}
      <instancedMesh ref={lamps} args={[undefined, undefined, globes.length]}>
        <sphereGeometry args={[GLOBE_RADIUS, 16, 12]} />
        <meshStandardMaterial color="#ffffff" emissive="#fffaf0" emissiveIntensity={0.6} roughness={0.3} />
      </instancedMesh>
    </>
  );
}

export default memo(GateSigns);
