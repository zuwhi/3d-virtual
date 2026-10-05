import { useEffect, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { Vector3, type Group, type PerspectiveCamera as PerspectiveCameraImpl } from "three";
import { isInsideBuilding, resolveCollisions } from "@/lib/virtual-company/collision";
import { CAMERA, PLAYER, SITE } from "@/lib/virtual-company/companyConfig";
import Character, {
  type CharacterPalette,
  type CharacterParts,
} from "../virtual-office/Character";

export type ExploreMode = "walk" | "fly";

const PALETTE: CharacterPalette = {
  skin: "#f6c9a4",
  hair: "#4a3428",
  shirt: "#f97316",
  pants: "#2f3b55",
  shoes: "#f5f5f5",
};

const MAX_FRAME_DELTA = 0.1;
// Pitch limits, in radians. Third person stops short of looking straight up,
// which would put the camera under the ground.
const PITCH_LIMIT = 1.45;
const THIRD_PERSON_PITCH: [number, number] = [-1.25, 0.5];
// The character model is 1.6 units tall; this makes the visitor about 1.75 m.
const MODEL_SCALE = 1.1;
const SCROLL_KEYS = new Set(["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

const forward = new Vector3();
const right = new Vector3();
const look = new Vector3();
const move = new Vector3();
const pivot = new Vector3();
const lookTarget = new Vector3();

function damp(sharpness: number, delta: number) {
  return 1 - Math.exp(-sharpness * delta);
}

// Player and camera for exploring the campus.
//
// Walk mode: the visitor moves on the ground with collision; the camera is
// either at eye level (first person) or orbiting behind (third person).
// Fly mode: the camera leaves the visitor and moves freely above the site.
// In both, the mouse turns the view: click to capture the pointer, or drag.
export default function ExplorerControls({
  mode,
  firstPerson,
  mapDotRef,
}: {
  mode: ExploreMode;
  firstPerson: boolean;
  // Player marker on the site map, moved here every frame without a re-render.
  mapDotRef: RefObject<HTMLDivElement | null>;
}) {
  const canvas = useThree((state) => state.gl.domElement);
  const camera = useRef<PerspectiveCameraImpl>(null);
  const player = useRef<Group>(null);
  const model = useRef<Group>(null);

  const keys = useRef(new Set<string>());
  const dragging = useRef(false);
  const yaw = useRef<number>(PLAYER.startYaw);
  const pitch = useRef(-0.08);
  const distance = useRef<number>(CAMERA.defaultDistance);
  const velocity = useRef(new Vector3());
  const stride = useRef(0);
  const cameraPosition = useRef(new Vector3());
  const flyPosition = useRef(new Vector3());
  const activeMode = useRef<ExploreMode | null>(null);
  const mapPose = useRef({ x: NaN, z: NaN, yaw: NaN });

  useEffect(() => {
    const held = keys.current;
    const onKeyDown = (event: KeyboardEvent) => {
      held.add(event.code);
      if (SCROLL_KEYS.has(event.code)) event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent) => held.delete(event.code);
    const releaseAll = () => {
      held.clear();
      dragging.current = false;
    };

    const onPointerDown = () => {
      dragging.current = true;
      // Capture the pointer for mouse-look where the browser allows it;
      // dragging works regardless.
      try {
        const request = canvas.requestPointerLock() as Promise<void> | undefined;
        request?.catch(() => {});
      } catch {
        // Pointer lock unavailable: drag-to-look still applies.
      }
    };
    const onPointerUp = () => {
      dragging.current = false;
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging.current && document.pointerLockElement !== canvas) return;
      yaw.current -= event.movementX * CAMERA.lookSensitivity;
      pitch.current -= event.movementY * CAMERA.lookSensitivity;
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const next = distance.current * Math.exp(event.deltaY * 0.0012);
      distance.current = Math.max(CAMERA.minDistance, Math.min(CAMERA.maxDistance, next));
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseAll);
    window.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseAll);
      window.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("wheel", onWheel);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    };
  }, [canvas]);

  useFrame((_, rawDelta) => {
    const cam = camera.current;
    const body = player.current;
    if (!cam || !body) return;
    const delta = Math.min(rawDelta, MAX_FRAME_DELTA);
    const held = keys.current;
    const axis = (positive: string[], negative: string[]) =>
      Number(positive.some((code) => held.has(code))) - Number(negative.some((code) => held.has(code)));

    // Entering fly mode starts the camera above where it was, looking down
    // toward the site.
    if (activeMode.current !== mode) {
      if (mode === "fly") {
        flyPosition.current.copy(cameraPosition.current);
        flyPosition.current.y = Math.max(flyPosition.current.y, CAMERA.flyStartHeight);
        pitch.current = -0.55;
      } else if (activeMode.current === "fly") {
        pitch.current = -0.08;
      }
      activeMode.current = mode;
    }

    // View direction. Yaw 0 looks north (-z); positive yaw turns left.
    yaw.current += axis(["ArrowLeft"], ["ArrowRight"]) * CAMERA.keyTurnSpeed * delta;
    const [minPitch, maxPitch] =
      mode === "walk" && !firstPerson ? THIRD_PERSON_PITCH : [-PITCH_LIMIT, PITCH_LIMIT];
    pitch.current = Math.max(minPitch, Math.min(maxPitch, pitch.current));
    const sinYaw = Math.sin(yaw.current);
    const cosYaw = Math.cos(yaw.current);
    const cosPitch = Math.cos(pitch.current);
    forward.set(-sinYaw, 0, -cosYaw);
    right.set(cosYaw, 0, -sinYaw);
    look.set(-sinYaw * cosPitch, Math.sin(pitch.current), -cosYaw * cosPitch);

    const ahead = axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]);
    const sideways = axis(["KeyD"], ["KeyA"]);
    const boost = held.has("ShiftLeft") || held.has("ShiftRight");

    if (mode === "fly") {
      const climb = axis(["Space", "KeyE"], ["KeyQ", "KeyC"]);
      move.set(0, 0, 0).addScaledVector(look, ahead).addScaledVector(right, sideways);
      move.y += climb;
      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(CAMERA.flySpeed * (boost ? CAMERA.flyBoost : 1) * delta);
      }
      const position = flyPosition.current.add(move);
      position.x = Math.max(SITE.minX - CAMERA.flyMargin, Math.min(SITE.maxX + CAMERA.flyMargin, position.x));
      position.z = Math.max(SITE.minZ - CAMERA.flyMargin, Math.min(SITE.maxZ + CAMERA.flyMargin, position.z));
      position.y = Math.max(CAMERA.flyMinHeight, Math.min(CAMERA.flyMaxHeight, position.y));
      velocity.current.set(0, 0, 0);
      cameraPosition.current.copy(position);
      lookTarget.copy(position).add(look);
    } else {
      // Walk: movement is relative to where the camera is facing.
      move.set(0, 0, 0).addScaledVector(forward, ahead).addScaledVector(right, sideways);
      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(boost ? PLAYER.sprintSpeed : PLAYER.walkSpeed);
      }
      const v = velocity.current;
      v.lerp(move, damp(PLAYER.acceleration, delta));
      if (move.lengthSq() === 0 && v.lengthSq() < 0.0004) v.set(0, 0, 0);
      body.position.x += v.x * delta;
      body.position.z += v.z * delta;
      resolveCollisions(body.position, PLAYER.radius);

      if (v.length() > 0.3) {
        const targetAngle = Math.atan2(v.x, v.z);
        let turn = targetAngle - body.rotation.y;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        body.rotation.y += turn * damp(PLAYER.turnSharpness, delta);
      }

      if (firstPerson) {
        cameraPosition.current.set(body.position.x, PLAYER.eyeHeight, body.position.z);
        lookTarget.copy(cameraPosition.current).add(look);
      } else {
        // Orbit behind the visitor. Pull the camera in if a building would
        // come between it and the visitor.
        pivot.set(body.position.x, PLAYER.eyeHeight + 0.2, body.position.z);
        let reach = distance.current;
        for (let d = 0.6; d <= distance.current; d += 0.4) {
          if (isInsideBuilding(pivot.x - look.x * d, pivot.y - look.y * d, pivot.z - look.z * d, 0.35)) {
            reach = Math.max(0.5, d - 0.5);
            break;
          }
        }
        move.copy(pivot).addScaledVector(look, -reach);
        move.y = Math.max(0.35, move.y);
        cameraPosition.current.lerp(move, damp(16, delta));
        lookTarget.copy(pivot).addScaledVector(look, 2);
      }
    }

    // The visitor is hidden in first person, where the camera is in its head.
    if (model.current) model.current.visible = !(mode === "walk" && firstPerson);
    cam.position.copy(cameraPosition.current);
    cam.lookAt(lookTarget);

    // Site map: player marker position, and heading of the current view.
    const dot = mapDotRef.current;
    const pose = mapPose.current;
    const { x, z } = body.position;
    if (dot && (pose.x !== x || pose.z !== z || pose.yaw !== yaw.current)) {
      pose.x = x;
      pose.z = z;
      pose.yaw = yaw.current;
      dot.style.left = `${((x - SITE.minX) / (SITE.maxX - SITE.minX)) * 100}%`;
      dot.style.top = `${((z - SITE.minZ) / (SITE.maxZ - SITE.minZ)) * 100}%`;
      dot.style.transform = `translate(-50%, -50%) rotate(${-yaw.current}rad)`;
    }
  });

  // Walk cycle that blends into a gentle idle as the visitor slows down.
  const animate = (parts: CharacterParts, time: number, rawDelta: number) => {
    const speed = velocity.current.length();
    const walk = Math.min(1, speed / PLAYER.walkSpeed);
    const idle = 1 - walk;
    stride.current += Math.min(rawDelta, MAX_FRAME_DELTA) * speed * 1.9;
    const swing = Math.sin(stride.current) * 0.75 * walk;
    const breath = Math.sin(time * 2);

    parts.leftLeg.rotation.x = swing;
    parts.rightLeg.rotation.x = -swing;
    parts.leftArm.rotation.x = -swing * 0.9;
    parts.leftArm.rotation.z = -0.06 - breath * 0.03 * idle - 0.08 * walk;
    parts.rightArm.rotation.x = swing * 0.9;
    parts.rightArm.rotation.z = 0.06 + breath * 0.03 * idle + 0.08 * walk;
    parts.upperBody.position.y = breath * 0.012 * idle + Math.abs(Math.sin(stride.current)) * 0.045 * walk;
    parts.upperBody.rotation.x = 0.07 * walk;
    parts.head.rotation.y = Math.sin(time * 0.55) * Math.sin(time * 0.17) * 0.35 * idle;
  };

  return (
    <>
      <PerspectiveCamera ref={camera} makeDefault fov={CAMERA.fov} near={0.15} far={4200} />
      <group ref={player} position={[PLAYER.start[0], 0, PLAYER.start[1]]} rotation={[0, Math.PI, 0]}>
        <group ref={model} scale={MODEL_SCALE}>
          <Character palette={PALETTE} animate={animate} />
        </group>
      </group>
    </>
  );
}
