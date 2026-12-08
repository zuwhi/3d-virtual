import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { Box } from "./primitives";

export interface CharacterPalette {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  shoes: string;
}

// The animatable parts of a character, handed to `animate` every frame.
export interface CharacterParts {
  upperBody: Group;
  head: Group;
  leftArm: Group;
  rightArm: Group;
  leftLeg: Group;
  rightLeg: Group;
}

// Poses the character for the current frame. `time` is seconds since start.
export type CharacterAnimator = (
  parts: CharacterParts,
  time: number,
  delta: number,
) => void;

// Raises the hips onto a chair seat and points the legs forward.
const SEAT_LIFT = 0.17;
const SEATED_LEG_ANGLE = -Math.PI / 2;

// Low-poly figure standing on its local origin, facing +z.
export default function Character({
  palette,
  animate,
  seated = false,
  longHair = false,
}: {
  palette: CharacterPalette;
  // The model has no behaviour of its own; its owner (Player, NPC) poses it.
  animate: CharacterAnimator;
  seated?: boolean;
  longHair?: boolean;
}) {
  const upperBody = useRef<Group>(null);
  const head = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const leftLeg = useRef<Group>(null);
  const rightLeg = useRef<Group>(null);
  const legAngle = seated ? SEATED_LEG_ANGLE : 0;

  // Built once the groups exist, then reused every frame.
  const parts = useRef<CharacterParts | null>(null);

  useFrame((state, delta) => {
    if (!parts.current) {
      if (
        !upperBody.current ||
        !head.current ||
        !leftArm.current ||
        !rightArm.current ||
        !leftLeg.current ||
        !rightLeg.current
      ) {
        return;
      }
      parts.current = {
        upperBody: upperBody.current,
        head: head.current,
        leftArm: leftArm.current,
        rightArm: rightArm.current,
        leftLeg: leftLeg.current,
        rightLeg: rightLeg.current,
      };
    }
    animate(parts.current, state.clock.elapsedTime, delta);
  });

  return (
    <group position={[0, seated ? SEAT_LIFT : 0, 0]}>
      {/* Legs pivot at the hip */}
      <group ref={leftLeg} position={[-0.115, 0.45, 0]} rotation={[legAngle, 0, 0]}>
        <Box size={[0.17, 0.36, 0.19]} position={[0, -0.18, 0]} color={palette.pants} />
        <Box size={[0.19, 0.1, 0.28]} position={[0, -0.4, 0.04]} color={palette.shoes} />
      </group>
      <group ref={rightLeg} position={[0.115, 0.45, 0]} rotation={[legAngle, 0, 0]}>
        <Box size={[0.17, 0.36, 0.19]} position={[0, -0.18, 0]} color={palette.pants} />
        <Box size={[0.19, 0.1, 0.28]} position={[0, -0.4, 0.04]} color={palette.shoes} />
      </group>

      <group ref={upperBody}>
        <Box size={[0.46, 0.52, 0.28]} position={[0, 0.7, 0]} color={palette.shirt} />
        <Box size={[0.47, 0.07, 0.29]} position={[0, 0.475, 0]} color={palette.pants} castShadow={false} />
        <Box size={[0.2, 0.06, 0.2]} position={[0, 0.975, 0]} color={palette.skin} castShadow={false} />

        {/* Arms pivot at the shoulder */}
        <group ref={leftArm} position={[-0.3, 0.93, 0]}>
          <Box size={[0.13, 0.36, 0.15]} position={[0, -0.18, 0]} color={palette.shirt} />
          <Box size={[0.12, 0.1, 0.13]} position={[0, -0.41, 0]} color={palette.skin} />
        </group>
        <group ref={rightArm} position={[0.3, 0.93, 0]}>
          <Box size={[0.13, 0.36, 0.15]} position={[0, -0.18, 0]} color={palette.shirt} />
          <Box size={[0.12, 0.1, 0.13]} position={[0, -0.41, 0]} color={palette.skin} />
        </group>

        {/* Head, face on +z */}
        <group ref={head} position={[0, 1.19, 0]}>
          <Box size={[0.48, 0.44, 0.44]} color={palette.skin} />
          <Box size={[0.52, 0.14, 0.48]} position={[0, 0.23, 0]} color={palette.hair} />
          <Box size={[0.52, 0.34, 0.1]} position={[0, 0.06, -0.21]} color={palette.hair} />
          <Box size={[0.52, 0.08, 0.06]} position={[0, 0.15, 0.22]} color={palette.hair} />
          {longHair && (
            <>
              <Box size={[0.52, 0.3, 0.1]} position={[0, -0.24, -0.21]} color={palette.hair} />
              <Box size={[0.06, 0.4, 0.3]} position={[-0.25, -0.02, -0.06]} color={palette.hair} />
              <Box size={[0.06, 0.4, 0.3]} position={[0.25, -0.02, -0.06]} color={palette.hair} />
            </>
          )}
          <Box size={[0.05, 0.08, 0.02]} position={[-0.1, 0, 0.225]} color="#2c3440" castShadow={false} />
          <Box size={[0.05, 0.08, 0.02]} position={[0.1, 0, 0.225]} color="#2c3440" castShadow={false} />
          <Box size={[0.1, 0.025, 0.02]} position={[0, -0.11, 0.225]} color="#c9705e" castShadow={false} />
          <Box size={[0.06, 0.04, 0.02]} position={[-0.17, -0.07, 0.225]} color="#f3a9a0" castShadow={false} />
          <Box size={[0.06, 0.04, 0.02]} position={[0.17, -0.07, 0.225]} color="#f3a9a0" castShadow={false} />
        </group>
      </group>
    </group>
  );
}
