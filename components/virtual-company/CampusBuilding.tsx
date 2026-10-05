import { memo, useEffect, useMemo } from "react";
import type { BuildingData } from "@/lib/virtual-company/buildings";
import { buildBuildingModel, hallTurn } from "./buildingModels";
import { getMaterial } from "./campusMaterials";
import type { ModelPart } from "./meshBuilder";

// Materials that neither cast nor need to receive shadows.
const NO_SHADOW = new Set(["groundShade"]);

// Draws a set of merged model parts, one mesh per material, and frees their
// geometry on unmount. Materials are shared, so they are left alone.
export function ModelParts({ parts }: { parts: ModelPart[] }) {
  useEffect(
    () => () => {
      for (const part of parts) part.geometry.dispose();
    },
    [parts],
  );

  return (
    <>
      {parts.map((part) => (
        <mesh
          key={part.material}
          geometry={part.geometry}
          material={getMaterial(part.material)}
          castShadow={!NO_SHADOW.has(part.material)}
          receiveShadow={!NO_SHADOW.has(part.material)}
          dispose={null}
        />
      ))}
    </>
  );
}

// One building's exterior, generated from its data.
function CampusBuilding({ building }: { building: BuildingData }) {
  const parts = useMemo(() => buildBuildingModel(building), [building]);
  return (
    <group
      position={[building.position[0], 0, building.position[1]]}
      rotation={[0, (building.rotation ?? 0) + hallTurn(building), 0]}
    >
      <ModelParts parts={parts} />
    </group>
  );
}

export default memo(CampusBuilding);
