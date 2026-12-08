import { memo, useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Matrix4, Vector3, type BufferGeometry, type Group } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BUILDINGS, totalHeight, type BuildingData } from "@/lib/virtual-company/buildings";
import { CAMERA } from "@/lib/virtual-company/companyConfig";
import { buildBuildingModel, hallTurn } from "./buildingModels";
import { getMaterial } from "./campusMaterials";
import type { ModelPart } from "./meshBuilder";
import { markShadowsDirty } from "./renderState";

// Materials that neither cast nor need to receive shadows.
const NO_SHADOW = new Set(["groundShade"]);

// Draws a set of merged model parts, one mesh per material, and frees their
// geometry on unmount. Materials are shared, so they are left alone.
// `casts` picks the parts that cast shadows (default: all but decals).
export function ModelParts({ parts, casts }: { parts: ModelPart[]; casts?: (material: string) => boolean }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    // New shadow casters: redraw the shadow map (and the frame).
    markShadowsDirty();
    invalidate();
    return () => {
      for (const part of parts) part.geometry.dispose();
      markShadowsDirty();
    };
  }, [parts, invalidate]);

  return (
    <>
      {parts.map((part) => (
        <mesh
          key={part.material}
          geometry={part.geometry}
          material={getMaterial(part.material)}
          castShadow={!NO_SHADOW.has(part.material) && (casts ? casts(part.material) : true)}
          receiveShadow={!NO_SHADOW.has(part.material)}
          dispose={null}
        />
      ))}
    </>
  );
}

// ---------------------------------------------------------------- clusters
//
// Every building is still generated on its own from its own data, but they
// are drawn in area clusters: each cluster's buildings are merged into one
// mesh per material. That cuts the draw calls from about ten per building to
// about twenty per cluster, while each cluster can still be skipped when it
// is out of view (three.js culls each mesh by its bounding sphere).
//
// Clusters are built one at a time, nearest to the camera first, so the site
// appears straight away and fills in over the first moments (progressive
// loading) instead of blocking until every building is generated.
//
// Level of detail: small surface details (doors, shutters, louvres, trims,
// bollards, painted lines) are a separate layer per cluster, drawn only
// within DETAIL_DISTANCE of it. Further away they are a pixel or two and
// cost draw calls and triangles for nothing.

const CLUSTER_SIZE = 140;
// Time spent generating buildings per frame while loading.
const BUILD_BUDGET_MS = 12;
const DETAIL_DISTANCE = 260;
const DETAIL = new Set(["door", "shutter", "louvre", "yellow", "dark", "trimBlue", "linePaint", "steel"]);
// Flush with a wall or the ground, or too small for a visible shadow.
const DETAIL_CASTS = new Set(["steel"]);

interface Cluster {
  key: string;
  buildings: BuildingData[];
  centre: Vector3;
  radius: number;
}

interface ClusterModel {
  shell: ModelPart[];
  detail: ModelPart[];
}

function makeClusters(): Cluster[] {
  const cells = new Map<string, BuildingData[]>();
  for (const building of BUILDINGS) {
    const key = `${Math.floor(building.position[0] / CLUSTER_SIZE)},${Math.floor(building.position[1] / CLUSTER_SIZE)}`;
    const cell = cells.get(key) ?? [];
    cell.push(building);
    cells.set(key, cell);
  }
  return [...cells].map(([key, buildings]) => {
    // Bounding sphere on the ground plane, generous enough for the roofs.
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
    let top = 0;
    for (const b of buildings) {
      const reach = Math.hypot(b.size[0], b.size[1]) / 2;
      x0 = Math.min(x0, b.position[0] - reach);
      x1 = Math.max(x1, b.position[0] + reach);
      z0 = Math.min(z0, b.position[1] - reach);
      z1 = Math.max(z1, b.position[1] + reach);
      top = Math.max(top, totalHeight(b));
    }
    const centre = new Vector3((x0 + x1) / 2, top / 2, (z0 + z1) / 2);
    return { key, buildings, centre, radius: Math.hypot(x1 - x0, z1 - z0, top) / 2 };
  });
}

const CLUSTERS = makeClusters();

const placement = new Matrix4();
const turn = new Matrix4();

// Generates a cluster's buildings and merges them by material, placed in
// site coordinates.
function buildCluster(cluster: Cluster): ClusterModel {
  const byMaterial = new Map<string, BufferGeometry[]>();
  for (const building of cluster.buildings) {
    placement.makeTranslation(building.position[0], 0, building.position[1]);
    placement.multiply(turn.makeRotationY((building.rotation ?? 0) + hallTurn(building)));
    for (const part of buildBuildingModel(building)) {
      part.geometry.applyMatrix4(placement);
      const list = byMaterial.get(part.material) ?? [];
      list.push(part.geometry);
      byMaterial.set(part.material, list);
    }
  }
  const shell: ModelPart[] = [];
  const detail: ModelPart[] = [];
  for (const [material, geometries] of byMaterial) {
    const geometry = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries);
    if (geometries.length > 1) for (const g of geometries) g.dispose();
    (DETAIL.has(material) ? detail : shell).push({ material, geometry });
  }
  return { shell, detail };
}

function ClusterMesh({ cluster, model }: { cluster: Cluster; model: ClusterModel }) {
  const detail = useRef<Group>(null);
  useFrame(({ camera }) => {
    const group = detail.current;
    if (!group) return;
    const near = camera.position.distanceTo(cluster.centre) - cluster.radius < DETAIL_DISTANCE;
    if (group.visible !== near) {
      group.visible = near;
      // The detail layer includes a few shadow casters (steel posts).
      markShadowsDirty();
    }
  });
  return (
    <>
      <ModelParts parts={model.shell} />
      <group ref={detail}>
        <ModelParts parts={model.detail} casts={(material) => DETAIL_CASTS.has(material)} />
      </group>
    </>
  );
}

// All building exteriors. `onProgress` is told how many clusters are ready.
function CampusBuildings({ onProgress }: { onProgress?: (ready: number, total: number) => void }) {
  const camera = useThree((state) => state.camera);
  const [models, setModels] = useState<{ cluster: Cluster; model: ClusterModel }[]>([]);

  useEffect(() => {
    // Nearest to the camera first; from the start view if the explorer's
    // camera has not been placed yet (the canvas's default one sits at
    // ground level at the origin).
    const from =
      camera.position.y > 1 ? camera.position.clone() : new Vector3(CAMERA.start[0], CAMERA.startHeight, CAMERA.start[1]);
    const queue = [...CLUSTERS].sort((a, b) => a.centre.distanceTo(from) - b.centre.distanceTo(from));
    let cancelled = false;
    let handle = 0;
    const built: { cluster: Cluster; model: ClusterModel }[] = [];
    // A few milliseconds of building per frame, so the page stays
    // responsive and the nearest buildings show up first.
    const next = () => {
      if (cancelled) return;
      const started = performance.now();
      while (queue.length && performance.now() - started < BUILD_BUDGET_MS) {
        const cluster = queue.shift()!;
        built.push({ cluster, model: buildCluster(cluster) });
      }
      setModels([...built]);
      onProgress?.(built.length, CLUSTERS.length);
      if (queue.length) handle = requestAnimationFrame(next);
    };
    handle = requestAnimationFrame(next);
    return () => {
      cancelled = true;
      cancelAnimationFrame(handle);
    };
    // Built once; the camera at mount only decides the order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {models.map(({ cluster, model }) => (
        <ClusterMesh key={cluster.key} cluster={cluster} model={model} />
      ))}
    </>
  );
}

export default memo(CampusBuildings);
