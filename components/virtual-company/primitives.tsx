import type { ThreeElements } from "@react-three/fiber";
import {
  BoxGeometry,
  CylinderGeometry,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";

// The whole office is built from these three shapes, so geometry and
// materials are shared: one unit box/sphere scaled per mesh, and one material
// per distinct colour, instead of a fresh pair for every mesh.
const UNIT_BOX = new BoxGeometry(1, 1, 1);
const UNIT_SPHERE = new SphereGeometry(1, 7, 5);
const cylinderGeometries = new Map<string, CylinderGeometry>();
const materials = new Map<string, MeshStandardMaterial>();

function getMaterial(color: string, emissive = "#000000", emissiveIntensity = 1) {
  const key = `${color}|${emissive}|${emissiveIntensity}`;
  let material = materials.get(key);
  if (!material) {
    material = new MeshStandardMaterial({
      color,
      emissive,
      emissiveIntensity,
      roughness: 0.85,
      flatShading: true,
    });
    materials.set(key, material);
  }
  return material;
}

function getCylinderGeometry(args: [number, number, number, number?]) {
  const [radiusTop, radiusBottom, height, segments = 12] = args;
  const key = `${radiusTop}|${radiusBottom}|${height}|${segments}`;
  let geometry = cylinderGeometries.get(key);
  if (!geometry) {
    geometry = new CylinderGeometry(radiusTop, radiusBottom, height, segments);
    cylinderGeometries.set(key, geometry);
  }
  return geometry;
}

type MeshProps = Omit<ThreeElements["mesh"], "args" | "geometry" | "material" | "scale">;

interface ShapeProps extends MeshProps {
  color: string;
  emissive?: string;
  emissiveIntensity?: number;
}

// `dispose={null}` keeps R3F from disposing the shared resources when a
// single mesh unmounts.
export function Box({
  size,
  color,
  emissive,
  emissiveIntensity,
  ...meshProps
}: ShapeProps & { size: [number, number, number] }) {
  return (
    <mesh
      castShadow
      receiveShadow
      {...meshProps}
      dispose={null}
      geometry={UNIT_BOX}
      material={getMaterial(color, emissive, emissiveIntensity)}
      scale={size}
    />
  );
}

// args: [radiusTop, radiusBottom, height, radialSegments]
export function Cylinder({
  args,
  color,
  emissive,
  emissiveIntensity,
  ...meshProps
}: ShapeProps & { args: [number, number, number, number?] }) {
  return (
    <mesh
      castShadow
      receiveShadow
      {...meshProps}
      dispose={null}
      geometry={getCylinderGeometry(args)}
      material={getMaterial(color, emissive, emissiveIntensity)}
    />
  );
}

export function Sphere({
  radius,
  color,
  emissive,
  emissiveIntensity,
  ...meshProps
}: ShapeProps & { radius: number }) {
  return (
    <mesh
      castShadow
      receiveShadow
      {...meshProps}
      dispose={null}
      geometry={UNIT_SPHERE}
      material={getMaterial(color, emissive, emissiveIntensity)}
      scale={radius}
    />
  );
}
