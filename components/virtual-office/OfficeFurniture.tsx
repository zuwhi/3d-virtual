import { memo, type ReactNode } from "react";
import { ROOM } from "@/lib/game/officeConfig";
import {
  CABINET_DEPTH,
  CABINET_WIDTH,
  CABINETS,
  DESK_CHAIR_DISTANCE,
  DESK_DEFAULT_WIDTH,
  DESK_DEPTH,
  DESKS,
  LOUNGE,
  MEETING,
  PLANTS,
  type DeskAccessory,
  type DeskDef,
  type Vec3,
} from "@/lib/game/officeLayout";
import { Box, Cylinder, Sphere } from "./primitives";

const HALF_W = ROOM.width / 2;
const HALF_D = ROOM.depth / 2;

interface Placement {
  position: Vec3;
  rotation?: number;
}

function Placed({
  position,
  rotation = 0,
  children,
}: Placement & { children: ReactNode }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {children}
    </group>
  );
}

// Faces -z (the sitter looks toward -z); the backrest is on the +z side.
function Chair({ color, ...placement }: Placement & { color: string }) {
  return (
    <Placed {...placement}>
      <Cylinder args={[0.26, 0.3, 0.05, 10]} position={[0, 0.03, 0]} color="#5b6472" />
      <Cylinder args={[0.04, 0.04, 0.4, 8]} position={[0, 0.25, 0]} color="#8a93a1" />
      <Box size={[0.52, 0.09, 0.5]} position={[0, 0.48, 0]} color={color} />
      <Box size={[0.5, 0.55, 0.09]} position={[0, 0.82, 0.24]} color={color} />
      {/* Armrests */}
      {[-0.28, 0.28].map((x) => (
        <group key={x} position={[x, 0, 0.04]}>
          <Box size={[0.05, 0.16, 0.05]} position={[0, 0.6, 0.1]} color="#5b6472" castShadow={false} />
          <Box size={[0.07, 0.04, 0.32]} position={[0, 0.69, 0]} color="#3d4654" castShadow={false} />
        </group>
      ))}
    </Placed>
  );
}

function Plant({ scale = 1, ...placement }: Placement & { scale?: number }) {
  return (
    <Placed {...placement}>
      <group scale={scale}>
        <Cylinder args={[0.26, 0.18, 0.42, 8]} position={[0, 0.21, 0]} color="#f2f0ec" />
        <Cylinder args={[0.04, 0.05, 0.4, 6]} position={[0, 0.6, 0]} color="#7a5a3c" />
        <Sphere radius={0.38} position={[0, 0.95, 0]} color="#5fb878" />
        <Sphere radius={0.27} position={[0.22, 1.22, 0.08]} color="#74c98a" />
        <Sphere radius={0.24} position={[-0.2, 1.25, -0.1]} color="#4fa868" />
      </group>
    </Placed>
  );
}

function Accessory({ kind, x }: { kind: DeskAccessory; x: number }) {
  switch (kind) {
    case "mug":
      return (
        <Cylinder args={[0.05, 0.045, 0.1, 8]} position={[x, 0.83, 0.1]} color="#ff8a6b" />
      );
    case "plant":
      return (
        <group position={[x, 0.78, -0.1]}>
          <Cylinder args={[0.07, 0.05, 0.1, 8]} position={[0, 0.05, 0]} color="#f2f0ec" />
          <Sphere radius={0.11} position={[0, 0.18, 0]} color="#5fb878" />
        </group>
      );
    case "books":
      return (
        <group position={[x, 0.78, -0.05]}>
          <Box size={[0.26, 0.05, 0.34]} position={[0, 0.025, 0]} color="#5b8def" />
          <Box size={[0.24, 0.05, 0.32]} position={[0.01, 0.075, 0]} rotation={[0, 0.2, 0]} color="#ffc857" />
          <Box size={[0.22, 0.04, 0.3]} position={[0, 0.12, 0]} rotation={[0, -0.15, 0]} color="#ef6f6c" />
        </group>
      );
    case "lamp":
      return (
        <group position={[x, 0.78, -0.2]}>
          <Cylinder args={[0.08, 0.09, 0.03, 8]} position={[0, 0.015, 0]} color="#3d4654" />
          <Cylinder args={[0.015, 0.015, 0.32, 6]} position={[0, 0.18, 0]} color="#3d4654" />
          <Cylinder
            args={[0.06, 0.11, 0.12, 8]}
            position={[0, 0.38, 0]}
            color="#ffd76a"
            emissive="#ffc94a"
            emissiveIntensity={0.5}
          />
        </group>
      );
  }
}

// Monitor screen faces +z; the chair sits on the +z side.
function Desk({
  position,
  width = DESK_DEFAULT_WIDTH,
  topColor = "#f0d5ae",
  screenColor = "#7fd4ff",
  chairColor = "#4f6bd8",
  chairOffset = 0,
  chairRotation = 0,
  accessory,
  accessorySide = 1,
}: Omit<DeskDef, "id">) {
  const legX = width / 2 - 0.1;
  return (
    <Placed position={position}>
      <Box size={[width, 0.08, DESK_DEPTH]} position={[0, 0.74, 0]} color={topColor} />
      <Box size={[0.08, 0.7, 0.85]} position={[-legX, 0.35, 0]} color="#ffffff" />
      <Box size={[0.08, 0.7, 0.85]} position={[legX, 0.35, 0]} color="#ffffff" />
      <Box size={[width - 0.2, 0.3, 0.04]} position={[0, 0.52, -0.4]} color="#ffffff" />

      {/* Monitor */}
      <Box size={[0.3, 0.03, 0.2]} position={[0, 0.795, -0.22]} color="#3d4654" />
      <Box size={[0.06, 0.22, 0.06]} position={[0, 0.9, -0.24]} color="#3d4654" />
      <Box size={[0.8, 0.48, 0.05]} position={[0, 1.22, -0.22]} color="#2c3440" />
      <Box
        size={[0.72, 0.4, 0.01]}
        position={[0, 1.22, -0.19]}
        color={screenColor}
        emissive={screenColor}
        emissiveIntensity={0.6}
        castShadow={false}
      />

      {/* Keyboard + mouse */}
      <Box size={[0.52, 0.03, 0.18]} position={[0, 0.795, 0.18]} color="#e6e9ee" castShadow={false} />
      <Box size={[0.08, 0.03, 0.12]} position={[0.4, 0.795, 0.18]} color="#e6e9ee" castShadow={false} />

      {/* Drawer pedestal, on the side away from the accessory */}
      <group position={[-accessorySide * (width / 2 - 0.36), 0.42, 0.02]}>
        <Box size={[0.44, 0.56, 0.76]} color="#eef1f5" />
        <Box size={[0.38, 0.22, 0.02]} position={[0, 0.13, 0.385]} color="#ffffff" castShadow={false} />
        <Box size={[0.38, 0.22, 0.02]} position={[0, -0.13, 0.385]} color="#ffffff" castShadow={false} />
        <Box size={[0.14, 0.03, 0.03]} position={[0, 0.13, 0.4]} color="#8a93a1" castShadow={false} />
        <Box size={[0.14, 0.03, 0.03]} position={[0, -0.13, 0.4]} color="#8a93a1" castShadow={false} />
      </group>

      <Accessory kind={accessory} x={accessorySide * (width / 2 - 0.3)} />

      <Chair
        position={[chairOffset, 0, DESK_CHAIR_DISTANCE]}
        rotation={chairRotation}
        color={chairColor}
      />
    </Placed>
  );
}

function MeetingArea() {
  const { position, tableWidth, tableDepth, seatXs, seatDistance } = MEETING;
  return (
    <group position={position}>
      <Box size={[5.6, 0.02, 4]} position={[0, 0.01, 0]} color="#b9d3ec" castShadow={false} />
      <Box size={[5.3, 0.02, 3.7]} position={[0, 0.015, 0]} color="#cfe3f5" castShadow={false} />
      <Box size={[tableWidth, 0.1, tableDepth]} position={[0, 0.74, 0]} color="#ffffff" />
      <Box size={[0.42, 0.03, 0.3]} position={[1.1, 0.805, 0.25]} rotation={[0, -0.2, 0]} color="#8a93a1" castShadow={false} />
      <Box size={[0.3, 0.01, 0.4]} position={[0.2, 0.795, -0.35]} rotation={[0, 0.5, 0]} color="#fdfdfd" castShadow={false} />
      <Box size={[0.3, 0.01, 0.4]} position={[-1.2, 0.795, -0.3]} rotation={[0, -0.25, 0]} color="#fff3c4" castShadow={false} />
      <Box size={[0.5, 0.7, 0.9]} position={[-1.3, 0.35, 0]} color="#c9b99f" />
      <Box size={[0.5, 0.7, 0.9]} position={[1.3, 0.35, 0]} color="#c9b99f" />
      <Box size={[0.5, 0.03, 0.36]} position={[-0.4, 0.805, 0.1]} rotation={[0, 0.3, 0]} color="#3d4654" />
      <Cylinder args={[0.05, 0.045, 0.1, 8]} position={[0.7, 0.84, -0.3]} color="#5b8def" />

      {seatXs.map((x, i) => (
        <Chair key={`back-${x}`} position={[x, 0, -seatDistance]} rotation={Math.PI + (i - 1) * 0.2} color="#3fb7a5" />
      ))}
      {seatXs.map((x, i) => (
        <Chair key={`front-${x}`} position={[x, 0, seatDistance]} rotation={(1 - i) * 0.25} color="#3fb7a5" />
      ))}
    </group>
  );
}

function Lounge() {
  const { sofaLength, sofaArmWidth, sofaDepth, coffeeTableOffset, coffeeTableRadius } = LOUNGE;
  const armX = sofaLength / 2;
  return (
    <group position={LOUNGE.position}>
      <Box size={[4.4, 0.02, 4]} position={[1.1, 0.01, 0]} color="#efc3a6" castShadow={false} />
      <Box size={[4.1, 0.02, 3.7]} position={[1.1, 0.015, 0]} color="#f7d9c4" castShadow={false} />

      {/* Framed prints on the wall behind the sofa */}
      <group position={[-0.62, 2.45, 0]}>
        <Box size={[0.05, 0.8, 0.62]} position={[0, 0, -0.55]} color="#ffffff" />
        <Box size={[0.02, 0.62, 0.44]} position={[0.03, 0, -0.55]} color="#7fb7e6" castShadow={false} />
        <Box size={[0.02, 0.2, 0.44]} position={[0.035, -0.21, -0.55]} color="#5fb878" castShadow={false} />
        <Box size={[0.05, 0.6, 0.8]} position={[0, 0.05, 0.45]} color="#ffffff" />
        <Box size={[0.02, 0.44, 0.64]} position={[0.03, 0.05, 0.45]} color="#ffd9a0" castShadow={false} />
        <Box size={[0.02, 0.2, 0.2]} position={[0.035, 0.08, 0.3]} color="#ef8f6c" castShadow={false} />
      </group>

      {/* Sofa, back against the left wall, facing +x */}
      <group rotation={[0, Math.PI / 2, 0]}>
        <Box size={[sofaLength, 0.36, sofaDepth]} position={[0, 0.26, 0]} color="#ef8f6c" />
        <Box size={[sofaLength, 0.62, 0.26]} position={[0, 0.62, -0.35]} color="#ef8f6c" />
        <Box size={[sofaArmWidth, 0.5, sofaDepth]} position={[-armX, 0.42, 0]} color="#e27d5a" />
        <Box size={[sofaArmWidth, 0.5, sofaDepth]} position={[armX, 0.42, 0]} color="#e27d5a" />
        <Box size={[1.1, 0.14, 0.62]} position={[-0.58, 0.5, 0.12]} color="#f6a586" />
        <Box size={[1.1, 0.14, 0.62]} position={[0.58, 0.5, 0.12]} color="#f6a586" />
        <Box size={[0.4, 0.4, 0.14]} position={[-0.85, 0.75, -0.15]} rotation={[-0.25, 0, 0.1]} color="#ffe08a" />
      </group>

      {/* Coffee table */}
      <group position={[coffeeTableOffset, 0, 0]}>
        <Cylinder args={[coffeeTableRadius, coffeeTableRadius, 0.06, 14]} position={[0, 0.42, 0]} color="#f0d5ae" />
        <Cylinder args={[0.08, 0.08, 0.36, 8]} position={[0, 0.21, 0]} color="#8a93a1" />
        <Cylinder args={[0.3, 0.34, 0.04, 12]} position={[0, 0.02, 0]} color="#8a93a1" />
        <Cylinder args={[0.05, 0.045, 0.1, 8]} position={[0.2, 0.5, 0.1]} color="#ffffff" />
        <Box size={[0.3, 0.04, 0.22]} position={[-0.15, 0.47, -0.1]} rotation={[0, 0.4, 0]} color="#5b8def" />
      </group>
    </group>
  );
}

// Faces +z locally.
function Cabinet({
  height,
  color,
  children,
  ...placement
}: Placement & { height: number; color: string; children?: ReactNode }) {
  const drawerCount = Math.round(height / 0.5);
  const drawerHeight = (height - 0.1) / drawerCount;
  return (
    <Placed {...placement}>
      <Box size={[CABINET_WIDTH, height, CABINET_DEPTH]} position={[0, height / 2, 0]} color={color} />
      {Array.from({ length: drawerCount }, (_, i) => {
        const y = 0.05 + drawerHeight * (i + 0.5);
        return (
          <group key={i} position={[0, y, CABINET_DEPTH / 2 + 0.005]}>
            <Box size={[CABINET_WIDTH - 0.12, drawerHeight - 0.06, 0.02]} color="#ffffff" castShadow={false} />
            <Box size={[0.3, 0.04, 0.04]} position={[0, 0, 0.03]} color="#8a93a1" castShadow={false} />
          </group>
        );
      })}
      <group position={[0, height, 0]}>{children}</group>
    </Placed>
  );
}

function Whiteboard({ position }: { position: Vec3 }) {
  return (
    <group position={position}>
      <Box size={[3.4, 1.9, 0.06]} position={[0, 0, 0.03]} color="#b8c0cc" />
      <Box size={[3.2, 1.7, 0.02]} position={[0, 0, 0.07]} color="#ffffff" castShadow={false} />
      <Box size={[1.4, 0.06, 0.01]} position={[-0.7, 0.5, 0.085]} color="#5b8def" castShadow={false} />
      <Box size={[1, 0.06, 0.01]} position={[-0.9, 0.25, 0.085]} color="#3d4654" castShadow={false} />
      <Box size={[1.2, 0.06, 0.01]} position={[-0.8, 0, 0.085]} color="#3d4654" castShadow={false} />
      <Box size={[0.25, 0.5, 0.01]} position={[0.6, -0.3, 0.085]} color="#3fb7a5" castShadow={false} />
      <Box size={[0.25, 0.8, 0.01]} position={[0.95, -0.15, 0.085]} color="#ffc857" castShadow={false} />
      <Box size={[0.25, 1.1, 0.01]} position={[1.3, 0, 0.085]} color="#ef6f6c" castShadow={false} />
      <Box size={[1.6, 0.05, 0.14]} position={[0, -0.97, 0.1]} color="#b8c0cc" />
      <Box size={[0.2, 0.05, 0.05]} position={[-0.3, -0.92, 0.1]} color="#ef6f6c" />
      <Box size={[0.2, 0.05, 0.05]} position={[0.05, -0.92, 0.1]} color="#5b8def" />
    </group>
  );
}

// Mounted on the left wall, face pointing toward +x.
function WallClock({ position }: { position: Vec3 }) {
  return (
    <group position={position} rotation={[0, 0, -Math.PI / 2]}>
      <Cylinder args={[0.42, 0.42, 0.08, 16]} position={[0, 0.04, 0]} color="#3d4654" />
      <Cylinder args={[0.35, 0.35, 0.02, 16]} position={[0, 0.09, 0]} color="#ffffff" castShadow={false} />
      <group position={[0, 0.11, 0]}>
        <Box size={[0.2, 0.01, 0.04]} position={[0.08, 0, 0]} color="#3d4654" castShadow={false} />
        <Box size={[0.03, 0.01, 0.28]} position={[0, 0, 0.12]} color="#3d4654" castShadow={false} />
        <Cylinder args={[0.03, 0.03, 0.02, 8]} color="#ef6f6c" castShadow={false} />
      </group>
    </group>
  );
}

function OfficeFurniture() {
  return (
    <group>
      {DESKS.map(({ id, ...desk }) => (
        <Desk key={id} {...desk} />
      ))}

      <MeetingArea />
      <Lounge />

      {CABINETS.map(({ id, position, height, color, plantOnTop }) => (
        <Cabinet key={id} position={position} rotation={Math.PI / 2} height={height} color={color}>
          {plantOnTop && <Plant position={[0, 0, 0]} scale={0.45} />}
        </Cabinet>
      ))}

      <Whiteboard position={[8.4, 2.1, -HALF_D]} />
      <WallClock position={[-HALF_W, 3, 1.2]} />

      {PLANTS.map(({ id, position, scale }) => (
        <Plant key={id} position={position} scale={scale} />
      ))}
    </group>
  );
}

// Static: never needs to re-render after mount.
export default memo(OfficeFurniture);
