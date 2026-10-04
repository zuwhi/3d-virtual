import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { useKeyboardControls } from "@react-three/drei";
import { Vector3, type Group } from "three";
import { moveWithCollision } from "@/lib/game/collision";
import type { WorldPoint } from "@/lib/game/grid";
import { CAMERA_OFFSET } from "@/lib/game/officeConfig";
import {
  PLAYER_ACCELERATION,
  PLAYER_ARRIVE_DISTANCE,
  PLAYER_SPEED,
  PLAYER_START,
  PLAYER_TURN_SHARPNESS,
  type MoveControl,
} from "@/lib/game/playerConfig";
import Character, {
  type CharacterPalette,
  type CharacterParts,
} from "./Character";

// Movement is screen-relative: "up" walks away from the camera along the floor.
const SCREEN_UP = new Vector3(-CAMERA_OFFSET[0], 0, -CAMERA_OFFSET[2]).normalize();
const SCREEN_RIGHT = new Vector3().crossVectors(SCREEN_UP, new Vector3(0, 1, 0));

const PLAYER_PALETTE: CharacterPalette = {
  skin: "#f6c9a4",
  hair: "#4a3428",
  shirt: "#4f8ef7",
  pants: "#2f3b55",
  shoes: "#f5f5f5",
};

const MAX_FRAME_DELTA = 0.1;
const STRIDE_FREQUENCY = 2.6;
const SWING_AMPLITUDE = 0.75;
const WAYPOINT_EPSILON = 0.02;
const MAX_BLOCKED_TIME = 0.4;

function damp(sharpness: number, delta: number) {
  return 1 - Math.exp(-sharpness * delta);
}

export default function Player({
  playerRef,
  routeRef,
  frozen,
}: {
  playerRef: RefObject<Group | null>;
  routeRef: RefObject<WorldPoint[]>;
  // While true (e.g. during dialogue) all movement input is ignored.
  frozen: boolean;
}) {
  const [, getKeys] = useKeyboardControls<MoveControl>();

  const velocity = useRef(new Vector3());
  const targetVelocity = useRef(new Vector3());
  const stridePhase = useRef(0);
  const blockedTime = useRef(0);

  useFrame((_, rawDelta) => {
    const player = playerRef.current;
    if (!player) return;
    const delta = Math.min(rawDelta, MAX_FRAME_DELTA);

    const keys = getKeys();
    const inputUp = frozen ? 0 : Number(keys.up) - Number(keys.down);
    const inputRight = frozen ? 0 : Number(keys.right) - Number(keys.left);

    const target = targetVelocity.current
      .set(0, 0, 0)
      .addScaledVector(SCREEN_UP, inputUp)
      .addScaledVector(SCREEN_RIGHT, inputRight);
    const v = velocity.current;
    const route = routeRef.current;

    // Keyboard input always wins and cancels any click-to-move route.
    if (target.lengthSq() > 0 || frozen) route.length = 0;

    // Drop waypoints the player is already standing on, and stop dead on the
    // last one so the player doesn't coast past the destination.
    const wasFollowing = route.length > 0;
    while (
      route.length > 0 &&
      Math.hypot(route[0].x - player.position.x, route[0].z - player.position.z) < WAYPOINT_EPSILON
    ) {
      route.shift();
    }
    if (wasFollowing && route.length === 0) v.set(0, 0, 0);

    if (route.length > 0) {
      // Follow the route: head straight for the next waypoint, never past it,
      // easing the speed up from rest and down into the final waypoint.
      const toX = route[0].x - player.position.x;
      const toZ = route[0].z - player.position.z;
      const distance = Math.hypot(toX, toZ);
      const cruise =
        route.length === 1
          ? PLAYER_SPEED * Math.min(1, 0.25 + distance / PLAYER_ARRIVE_DISTANCE)
          : PLAYER_SPEED;
      const speed = v.length() + (cruise - v.length()) * damp(PLAYER_ACCELERATION, delta);
      const step = Math.min(speed * delta, distance);
      v.set(toX / distance, 0, toZ / distance).multiplyScalar(speed);

      const beforeX = player.position.x;
      const beforeZ = player.position.z;
      moveWithCollision(player.position, (toX / distance) * step, (toZ / distance) * step);

      // Routes are planned over walkable cells, so this only trips if the
      // player is somehow wedged; give up rather than push forever.
      const moved = Math.hypot(player.position.x - beforeX, player.position.z - beforeZ);
      blockedTime.current = moved < step * 0.2 ? blockedTime.current + delta : 0;
      if (blockedTime.current > MAX_BLOCKED_TIME) {
        route.length = 0;
        blockedTime.current = 0;
      }
    } else {
      if (target.lengthSq() > 0) target.normalize().multiplyScalar(PLAYER_SPEED);
      v.lerp(target, damp(PLAYER_ACCELERATION, delta));
      if (target.lengthSq() === 0 && v.lengthSq() < 0.0004) v.set(0, 0, 0);
      moveWithCollision(player.position, v.x * delta, v.z * delta);
    }

    const speed = v.length();
    if (speed > 0.2) {
      const targetAngle = Math.atan2(v.x, v.z);
      let diff = targetAngle - player.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      player.rotation.y += diff * damp(PLAYER_TURN_SHARPNESS, delta);
    }

  });

  // Walk cycle that blends into a gentle idle sway as the player slows down.
  const animate = (parts: CharacterParts, t: number, rawDelta: number) => {
    const speed = velocity.current.length();
    const walk = Math.min(1, speed / PLAYER_SPEED);
    const idle = 1 - walk;
    stridePhase.current += Math.min(rawDelta, MAX_FRAME_DELTA) * speed * STRIDE_FREQUENCY;
    const swing = Math.sin(stridePhase.current) * SWING_AMPLITUDE * walk;

    const breath = Math.sin(t * 2);

    parts.leftLeg.rotation.x = swing;
    parts.rightLeg.rotation.x = -swing;
    parts.leftArm.rotation.x = -swing * 0.9;
    parts.leftArm.rotation.z = -0.06 - breath * 0.03 * idle - 0.08 * walk;
    parts.rightArm.rotation.x = swing * 0.9;
    parts.rightArm.rotation.z = 0.06 + breath * 0.03 * idle + 0.08 * walk;

    // Walking: bounce twice per stride, lean into the motion and sway the
    // shoulders. Idle: breathe and glance around now and then.
    parts.upperBody.position.y =
      breath * 0.012 * idle + Math.abs(Math.sin(stridePhase.current)) * 0.045 * walk;
    parts.upperBody.rotation.x = 0.07 * walk;
    parts.upperBody.rotation.z = Math.sin(stridePhase.current) * 0.035 * walk;
    parts.head.rotation.y = Math.sin(t * 0.55) * Math.sin(t * 0.17) * 0.35 * idle;
    parts.head.rotation.x = Math.sin(t * 0.9) * 0.03 * idle - 0.04 * walk;
  };

  return (
    <group ref={playerRef} position={[PLAYER_START[0], 0, PLAYER_START[1]]}>
      <Character palette={PLAYER_PALETTE} animate={animate} />
    </group>
  );
}
