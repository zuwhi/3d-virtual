import { memo } from "react";
import type { WorldPoint } from "@/lib/game/grid";
import { ROOM } from "@/lib/game/officeConfig";
import { Box } from "./primitives";

const HALF_W = ROOM.width / 2;
const HALF_D = ROOM.depth / 2;
const WALL_T = ROOM.wallThickness;

const WALL_COLOR = "#f3efe6";
const TRIM_COLOR = "#c9b99f";
const FLOOR_COLOR = "#ead9bf";
const FLOOR_LINE_COLOR = "#dcc8a8";

const WINDOW_XS = [-8, -2.5, 3];
const PLANK_SPACING = 2;
const PLANK_LINES = Array.from(
  { length: ROOM.depth / PLANK_SPACING - 1 },
  (_, i) => -HALF_D + (i + 1) * PLANK_SPACING,
);

function Window({ x }: { x: number }) {
  return (
    <group position={[x, 2.3, -HALF_D]}>
      <Box size={[3.4, 2.1, 0.08]} position={[0, 0, 0.04]} color="#ffffff" />
      <Box
        size={[3.1, 1.8, 0.02]}
        position={[0, 0, 0.09]}
        color="#aee0f7"
        emissive="#8fd0f0"
        emissiveIntensity={0.55}
        castShadow={false}
      />
      <Box size={[0.08, 1.8, 0.04]} position={[0, 0, 0.1]} color="#ffffff" />
      <Box size={[3.1, 0.08, 0.04]} position={[0, 0.25, 0.1]} color="#ffffff" />
      <Box size={[3.6, 0.08, 0.3]} position={[0, -1.09, 0.15]} color="#ffffff" />
      {/* Roller blind */}
      <Box size={[3.4, 0.14, 0.14]} position={[0, 1.02, 0.12]} color="#dfe5ec" />
      <Box size={[3.1, 0.34, 0.03]} position={[0, 0.78, 0.12]} color="#f6f8fa" castShadow={false} />
    </group>
  );
}

function OfficeRoom({
  onFloorClick,
}: {
  onFloorClick: (point: WorldPoint) => void;
}) {
  return (
    <group>
      {/* Floor slab. It is the only mesh with a pointer handler, so a click
          over furniture resolves to the floor point underneath the cursor. */}
      <Box
        size={[ROOM.width, 0.3, ROOM.depth]}
        position={[0, -0.15, 0]}
        color={FLOOR_COLOR}
        castShadow={false}
        onClick={(event) => {
          event.stopPropagation();
          onFloorClick({ x: event.point.x, z: event.point.z });
        }}
      />
      {PLANK_LINES.map((z) => (
        <Box
          key={z}
          size={[ROOM.width, 0.01, 0.04]}
          position={[0, 0.005, z]}
          color={FLOOR_LINE_COLOR}
          castShadow={false}
        />
      ))}

      {/* Back wall (windows) */}
      <Box
        size={[ROOM.width + WALL_T, ROOM.wallHeight, WALL_T]}
        position={[-WALL_T / 2, ROOM.wallHeight / 2, -HALF_D - WALL_T / 2]}
        color={WALL_COLOR}
      />
      <Box
        size={[ROOM.width, 0.18, 0.05]}
        position={[0, 0.09, -HALF_D + 0.025]}
        color={TRIM_COLOR}
        castShadow={false}
      />
      {WINDOW_XS.map((x) => (
        <Window key={x} x={x} />
      ))}

      {/* Left wall */}
      <Box
        size={[WALL_T, ROOM.wallHeight, ROOM.depth]}
        position={[-HALF_W - WALL_T / 2, ROOM.wallHeight / 2, 0]}
        color={WALL_COLOR}
      />
      <Box
        size={[0.05, 0.18, ROOM.depth]}
        position={[-HALF_W + 0.025, 0.09, 0]}
        color={TRIM_COLOR}
        castShadow={false}
      />
    </group>
  );
}

export default memo(OfficeRoom);
