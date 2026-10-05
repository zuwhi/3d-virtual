import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { Color, Object3D, type InstancedMesh } from "three";
import { MAIN_HALL } from "@/lib/virtual-company/buildings";
import { SITE } from "@/lib/virtual-company/companyConfig";
import {
  BIKE_SHELTER,
  CANOPIES,
  FIELDS,
  GATE,
  LAWNS,
  PARKED_CARS,
  PUBLIC_ROAD,
  ROADS,
  TREES,
  type Rect,
} from "@/lib/virtual-company/siteLayout";
import { ModelParts } from "./CampusBuilding";
import { ModelBuilder } from "./meshBuilder";

const bounds = (r: Rect) => ({
  x0: r.x - r.width / 2,
  x1: r.x + r.width / 2,
  z0: r.z - r.depth / 2,
  z1: r.z + r.depth / 2,
});

function addGround(m: ModelBuilder) {
  // Farmland to the horizon, with the fields from the aerial photo on top.
  m.top("farmland", -1400, 1400, -1400, 1400, -0.3);
  for (const field of FIELDS) {
    const { x0, x1, z0, z1 } = bounds(field);
    m.top(field.color, x0, x1, z0, z1, -0.18);
  }

  // Public road with a dashed centre line.
  const road = bounds(PUBLIC_ROAD);
  m.top("publicRoad", road.x0, road.x1, road.z0, road.z1, -0.06);
  for (let x = road.x0 + 4; x < road.x1; x += 12) {
    m.top("roadPaint", x, x + 5, PUBLIC_ROAD.z - 0.1, PUBLIC_ROAD.z + 0.1, -0.04);
  }

  // Concrete yard inside the fence.
  m.top("yard", SITE.minX, SITE.maxX, SITE.minZ, SITE.maxZ, 0);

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
    const { x0, x1, z0, z1 } = bounds(lane);
    m.top("asphalt", x0, x1, z0, z1, 0.02);
    // Edge lines along the two long sides.
    if (lane.width > lane.depth) {
      m.top("roadPaint", x0, x1, z0 + 0.15, z0 + 0.27, 0.03);
      m.top("roadPaint", x0, x1, z1 - 0.27, z1 - 0.15, 0.03);
    } else {
      m.top("roadPaint", x0 + 0.15, x0 + 0.27, z0, z1, 0.03);
      m.top("roadPaint", x1 - 0.27, x1 - 0.15, z0, z1, 0.03);
    }
  }
}

function addFence(m: ModelBuilder) {
  const height = 2.3;
  const spacing = 4.4;

  // One straight run: posts, two rails and a mesh panel between them.
  const run = (fromX: number, fromZ: number, toX: number, toZ: number) => {
    const length = Math.hypot(toX - fromX, toZ - fromZ);
    const alongX = fromZ === toZ;
    const posts = Math.max(1, Math.round(length / spacing));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      m.box("steel", [fromX + (toX - fromX) * t, height / 2, fromZ + (toZ - fromZ) * t], [0.12, height, 0.12]);
    }
    const centre: [number, number] = [(fromX + toX) / 2, (fromZ + toZ) / 2];
    for (const y of [0.25, height - 0.08]) {
      m.box("steel", [centre[0], y, centre[1]], alongX ? [length, 0.07, 0.07] : [0.07, 0.07, length], true);
    }
    if (alongX) m.south("fenceMesh", Math.min(fromX, toX), Math.max(fromX, toX), 0.28, height - 0.1, fromZ);
    else m.east("fenceMesh", Math.min(fromZ, toZ), Math.max(fromZ, toZ), 0.28, height - 0.1, fromX);
  };

  run(SITE.minX, SITE.minZ, SITE.maxX, SITE.minZ);
  run(SITE.minX, SITE.minZ, SITE.minX, SITE.maxZ);
  run(SITE.maxX, SITE.minZ, SITE.maxX, SITE.maxZ);
  run(SITE.minX, SITE.maxZ, GATE.minX, SITE.maxZ);
  run(GATE.maxX, SITE.maxZ, SITE.maxX, SITE.maxZ);

  // Gate pillars with caps, and the sliding gate drawn back to the east.
  for (const x of [GATE.minX, GATE.maxX]) {
    m.box("render", [x, 1.6, SITE.maxZ], [1.1, 3.2, 1.1]);
    m.box("dark", [x, 3.28, SITE.maxZ], [1.4, 0.16, 1.4], true);
  }
  const gateLength = GATE.maxX - GATE.minX;
  const gateX = GATE.maxX + 0.9 + gateLength / 2;
  const gateZ = SITE.maxZ - 0.9;
  m.box("trimBlue", [gateX, 1.95, gateZ], [gateLength, 0.12, 0.1], true);
  m.box("trimBlue", [gateX, 0.25, gateZ], [gateLength, 0.12, 0.1], true);
  for (let i = 0; i <= gateLength / 0.3; i++) {
    m.box("trimBlue", [gateX - gateLength / 2 + i * 0.3, 1.1, gateZ], [0.05, 1.7, 0.05]);
  }
  // Boom barrier, raised.
  m.box("yellow", [GATE.minX + 1.4, 0.6, SITE.maxZ - 3], [0.3, 1.2, 0.3]);
  m.box("white", [GATE.minX + 1.4, 2.6, SITE.maxZ - 3], [0.12, 3, 0.12]);
}

// Pitched glazed canopies spanning the lanes between the main halls.
function addCanopies(m: ModelBuilder) {
  const eave = MAIN_HALL.height - 0.9;
  const ridge = eave + 0.8;
  for (const canopy of CANOPIES) {
    const { x0, x1, z0, z1 } = bounds(canopy);
    const mid = canopy.x;
    m.polygon("canopyGlass", [[x1, eave, z1], [x1, eave, z0], [mid, ridge, z0], [mid, ridge, z1]]);
    m.polygon("canopyGlass", [[x0, eave, z0], [x0, eave, z1], [mid, ridge, z1], [mid, ridge, z0]]);
    // Ridge beam, edge beams and tie beams at intervals.
    m.box("white", [mid, ridge, canopy.z], [0.16, 0.2, canopy.depth], true);
    m.box("white", [x0 + 0.08, eave - 0.06, canopy.z], [0.16, 0.2, canopy.depth], true);
    m.box("white", [x1 - 0.08, eave - 0.06, canopy.z], [0.16, 0.2, canopy.depth], true);
    const ties = Math.round(canopy.depth / 7.5);
    for (let i = 0; i <= ties; i++) {
      m.box("white", [mid, eave - 0.06, z0 + (canopy.depth * i) / ties], [canopy.width, 0.14, 0.14], true);
    }
  }
}

function addBikeShelter(m: ModelBuilder) {
  const { x0, x1, z0, z1 } = bounds(BIKE_SHELTER);
  // Mono-pitch roof on a row of posts along the back.
  m.polygon("roofBlue", [[x1, 2.6, z1], [x1, 2.6, z0], [x0, 3.3, z0], [x0, 3.3, z1]]);
  const posts = Math.round(BIKE_SHELTER.depth / 6);
  for (let i = 0; i <= posts; i++) {
    const z = z0 + 0.3 + ((BIKE_SHELTER.depth - 0.6) * i) / posts;
    m.box("steel", [x0 + 0.4, 1.6, z], [0.14, 3.2, 0.14]);
    m.box("steel", [BIKE_SHELTER.x, 2.88, z], [BIKE_SHELTER.width - 0.4, 0.1, 0.1], true);
  }
  m.top("concrete", x0, x1, z0, z1, 0.05);
  // Parked motorbikes, as simple blocks.
  for (let z = z0 + 2; z < z1 - 1; z += 2.4) {
    m.box("dark", [BIKE_SHELTER.x + 0.6, 0.55, z], [1.9, 0.7, 0.5]);
    m.box("gloss:#9f1d1d", [BIKE_SHELTER.x + 0.3, 0.95, z], [0.9, 0.3, 0.45]);
  }
}

function addCars(m: ModelBuilder) {
  for (const car of PARKED_CARS) {
    const paint = `gloss:${car.color}`;
    m.box(paint, [car.x, 0.7, car.z], [1.85, 0.75, 4.4], true);
    m.box("glass", [car.x, 1.32, car.z + 0.2], [1.6, 0.56, 2.3]);
    m.box(paint, [car.x, 1.62, car.z + 0.2], [1.62, 0.06, 2.2]);
    for (const wheelX of [-0.86, 0.86]) {
      for (const wheelZ of [-1.4, 1.4]) {
        m.box("dark", [car.x + wheelX, 0.33, car.z + wheelZ], [0.24, 0.66, 0.66], true);
      }
    }
    // Bay line on the driver's side.
    m.top("roadPaint", car.x - 2.56, car.x - 2.44, car.z - 2.6, car.z + 2.6, 0.012);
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

// Ground, roads, fence, canopies, parking and trees. Everything except the
// trees is merged into a few meshes; nothing here changes after mount.
function CampusEnvironment() {
  const parts = useMemo(() => {
    const m = new ModelBuilder();
    addGround(m);
    addFence(m);
    addCanopies(m);
    addBikeShelter(m);
    addCars(m);
    return m.build();
  }, []);

  return (
    <>
      <ModelParts parts={parts} />
      <Trees />
    </>
  );
}

export default memo(CampusEnvironment);
