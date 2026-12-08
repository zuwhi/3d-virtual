import { useEffect, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { Vector3, type PerspectiveCamera as PerspectiveCameraImpl } from "three";
import { BUILDINGS, totalHeight } from "@/lib/virtual-company/buildings";
import { distanceToRect } from "@/lib/virtual-company/collision";
import { CAMERA, SITE } from "@/lib/virtual-company/companyConfig";
import { isTyping } from "@/lib/virtual-company/annotations";
import { fromRoomFrame, isEnterable, roofHeightAt, toRoomFrame, type Room } from "@/lib/virtual-company/interior";

const MAX_FRAME_DELTA = 0.1;
// Pitch limit, in radians: just short of straight up or down.
const PITCH_LIMIT = 1.45;
const SCROLL_KEYS = new Set(["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
// A building counts as near (and can be gone into with E) within this many
// metres of its walls, when the camera is no higher than this above its roof.
const NEAR_BUILDING = 6;
const ENTERABLE = BUILDINGS.filter(isEnterable).map((building) => ({
  id: building.id,
  top: totalHeight(building),
  rect: { x: building.position[0], z: building.position[1], width: building.size[0], depth: building.size[1], rotation: building.rotation },
}));
// Outside, the camera keeps this far off the walls and roofs of buildings
// that can be gone into: they are entered with E, not by flying through.
const WALL_CLEARANCE = 0.6;

function blocked(x: number, y: number, z: number): boolean {
  return ENTERABLE.some(
    (candidate) => y < candidate.top + WALL_CLEARANCE && distanceToRect(candidate.rect, x, z) < WALL_CLEARANCE,
  );
}

// Inside a building the camera is slower, and kept this far off the walls,
// floor and roof.
const INDOOR_SPEED = 9;
const INDOOR_MARGIN = 0.4;
// Heights the camera arrives at inside (at most) and outside after leaving.
const INDOOR_HEIGHT = 4;
const OUTDOOR_HEIGHT = 8;

const forward = new Vector3();
const right = new Vector3();
const move = new Vector3();
const lookTarget = new Vector3();

// The free camera the campus is explored with. WASD moves along the view,
// Space and Q go up and down, Shift is faster, and the wheel pushes forward
// or back. The mouse turns the view: click to capture the pointer, or drag.
// With a free cursor (edit mode) the pointer is never captured, so things in
// the view can be clicked; dragging still turns the view.
//
// Buildings are solid from outside: the camera slides along their walls and
// roofs. Going in (E) puts it inside the room, where it stays until it leaves.
export default function ExplorerControls({
  mapDotRef,
  freeCursor = false,
  placing = false,
  room = null,
  lookBlockedRef,
  onNearBuilding,
}: {
  // Camera marker on the site map, moved here every frame without a re-render.
  mapDotRef: RefObject<HTMLDivElement | null>;
  freeCursor?: boolean;
  // A picture is being placed: the wheel resizes it instead of moving.
  placing?: boolean;
  // Inside a building: the camera is kept in this room.
  room?: Room | null;
  // While true, dragging does not turn the view (a picture is being dragged).
  lookBlockedRef?: RefObject<boolean>;
  // Told which enterable building the camera is next to, if any.
  onNearBuilding?: (id: string | null, x: number, z: number) => void;
}) {
  const canvas = useThree((state) => state.gl.domElement);
  // The canvas draws on demand: input asks for a frame, and the frame asks
  // for the next one for as long as the camera is moving.
  const invalidate = useThree((state) => state.invalidate);
  const camera = useRef<PerspectiveCameraImpl>(null);

  const keys = useRef(new Set<string>());
  const dragging = useRef(false);
  const yaw = useRef<number>(CAMERA.startYaw);
  const pitch = useRef<number>(CAMERA.startPitch);
  const position = useRef(new Vector3(CAMERA.start[0], CAMERA.startHeight, CAMERA.start[1]));
  // Wheel pushes, in metres still to travel along the view.
  const push = useRef(0);
  const mapPose = useRef({ x: NaN, z: NaN, yaw: NaN });
  const freeCursorRef = useRef(freeCursor);
  const placingRef = useRef(placing);
  const activeRoom = useRef<Room | null>(null);
  const nearCheck = useRef({ timer: 0, id: null as string | null });

  useEffect(() => {
    freeCursorRef.current = freeCursor;
    placingRef.current = placing;
    if (freeCursor && document.pointerLockElement === canvas) document.exitPointerLock();
  }, [freeCursor, placing, canvas]);

  useEffect(() => {
    const held = keys.current;
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event)) return;
      held.add(event.code);
      if (SCROLL_KEYS.has(event.code)) event.preventDefault();
      invalidate();
    };
    const onKeyUp = (event: KeyboardEvent) => held.delete(event.code);
    const releaseAll = () => {
      held.clear();
      dragging.current = false;
    };

    const onPointerDown = () => {
      dragging.current = true;
      if (freeCursorRef.current) return;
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
      if (lookBlockedRef?.current) return;
      yaw.current -= event.movementX * CAMERA.lookSensitivity;
      pitch.current -= event.movementY * CAMERA.lookSensitivity;
      invalidate();
    };
    const onWheel = (event: WheelEvent) => {
      if (placingRef.current) return;
      event.preventDefault();
      // Further per notch the higher the camera is, so it works both in a
      // room and high over the site.
      const step = Math.max(1.5, position.current.y * 0.25);
      push.current -= Math.sign(event.deltaY) * Math.min(3, Math.abs(event.deltaY) / 100) * step;
      invalidate();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseAll);
    // Keys held when a text field takes focus would never see their keyup.
    document.addEventListener("focusin", releaseAll);
    window.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseAll);
      document.removeEventListener("focusin", releaseAll);
      window.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("wheel", onWheel);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    };
  }, [canvas, lookBlockedRef, invalidate]);

  useFrame((_, rawDelta) => {
    const cam = camera.current;
    if (!cam) return;
    const delta = Math.min(rawDelta, MAX_FRAME_DELTA);
    const held = keys.current;
    const axis = (positive: string[], negative: string[]) =>
      Number(positive.some((code) => held.has(code))) - Number(negative.some((code) => held.has(code)));
    const at = position.current;

    // Going in or out of a building through its door.
    if (activeRoom.current !== room) {
      const target = room ? room.spawn : activeRoom.current?.exit;
      if (target) {
        at.set(target.x, room ? Math.min(INDOOR_HEIGHT, room.height * 0.6) : OUTDOOR_HEIGHT, target.z);
        yaw.current = target.yaw;
        pitch.current = room ? -0.1 : -0.2;
        push.current = 0;
      }
      activeRoom.current = room;
    }

    // View direction. Yaw 0 looks north (-z); positive yaw turns left.
    yaw.current += axis(["ArrowLeft"], ["ArrowRight"]) * CAMERA.keyTurnSpeed * delta;
    pitch.current = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch.current));
    const sinYaw = Math.sin(yaw.current);
    const cosYaw = Math.cos(yaw.current);
    const cosPitch = Math.cos(pitch.current);
    forward.set(-sinYaw * cosPitch, Math.sin(pitch.current), -cosYaw * cosPitch);
    right.set(cosYaw, 0, -sinYaw);

    const ahead = axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]);
    const sideways = axis(["KeyD"], ["KeyA"]);
    const climb = axis(["Space"], ["KeyQ", "KeyC"]);
    const boost = held.has("ShiftLeft") || held.has("ShiftRight");

    move.set(0, 0, 0).addScaledVector(forward, ahead).addScaledVector(right, sideways);
    move.y += climb;
    if (move.lengthSq() > 0) {
      const speed = room ? INDOOR_SPEED : CAMERA.flySpeed;
      move.normalize().multiplyScalar(speed * (boost ? CAMERA.flyBoost : 1) * delta);
    }
    // Ease out the wheel pushes.
    const pushed = push.current * Math.min(1, delta * 8);
    push.current -= pushed;
    move.addScaledVector(forward, pushed);

    // Keep drawing while a key is held or a wheel push is still easing out.
    if (ahead || sideways || climb || held.has("ArrowLeft") || held.has("ArrowRight") || Math.abs(push.current) > 0.01) {
      invalidate();
    }

    const before = { x: at.x, y: at.y, z: at.z };
    at.add(move);
    if (room) {
      // Inside: kept within the walls, above the floor and under the roof.
      let [u, v] = toRoomFrame(room.building, at.x, at.z);
      u = Math.max(-room.halfWidth + INDOOR_MARGIN, Math.min(room.halfWidth - INDOOR_MARGIN, u));
      v = Math.max(-room.halfDepth + INDOOR_MARGIN, Math.min(room.halfDepth - INDOOR_MARGIN, v));
      [at.x, at.z] = fromRoomFrame(room.building, u, v);
      at.y = Math.max(INDOOR_MARGIN + 0.2, Math.min(roofHeightAt(room, u, v) - INDOOR_MARGIN, at.y));
    } else {
      at.x = Math.max(SITE.minX - CAMERA.flyMargin, Math.min(SITE.maxX + CAMERA.flyMargin, at.x));
      at.z = Math.max(SITE.minZ - CAMERA.flyMargin, Math.min(SITE.maxZ + CAMERA.flyMargin, at.z));
      at.y = Math.max(CAMERA.flyMinHeight, Math.min(CAMERA.flyMaxHeight, at.y));
      // Walls and roofs stop the camera one axis at a time, so it slides
      // along them. (Not if it somehow already is inside one: it can leave.)
      if (!blocked(before.x, before.y, before.z)) {
        if (blocked(at.x, before.y, before.z)) at.x = before.x;
        if (blocked(at.x, before.y, at.z)) at.z = before.z;
        if (blocked(at.x, at.y, at.z)) at.y = before.y;
      }
    }

    cam.position.copy(at);
    cam.lookAt(lookTarget.copy(at).add(forward));

    // Which building is close enough to go into, checked a few times a second.
    const near = nearCheck.current;
    near.timer -= delta;
    if (near.timer <= 0 && onNearBuilding) {
      near.timer = 0.25;
      let nearest: string | null = null;
      if (!room) {
        let best = NEAR_BUILDING;
        for (const candidate of ENTERABLE) {
          if (at.y > candidate.top + NEAR_BUILDING) continue;
          const gap = distanceToRect(candidate.rect, at.x, at.z);
          if (gap < best) {
            best = gap;
            nearest = candidate.id;
          }
        }
      }
      if (nearest !== near.id) {
        near.id = nearest;
        onNearBuilding(nearest, at.x, at.z);
      }
    }

    // Site map: camera marker position, and heading of the view.
    const dot = mapDotRef.current;
    const pose = mapPose.current;
    if (dot && (pose.x !== at.x || pose.z !== at.z || pose.yaw !== yaw.current)) {
      pose.x = at.x;
      pose.z = at.z;
      pose.yaw = yaw.current;
      dot.style.left = `${((at.x - SITE.minX) / (SITE.maxX - SITE.minX)) * 100}%`;
      dot.style.top = `${((at.z - SITE.minZ) / (SITE.maxZ - SITE.minZ)) * 100}%`;
      dot.style.transform = `translate(-50%, -50%) rotate(${-yaw.current}rad)`;
    }
  });

  return <PerspectiveCamera ref={camera} makeDefault fov={CAMERA.fov} near={0.15} far={4200} />;
}
