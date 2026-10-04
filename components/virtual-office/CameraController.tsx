import { useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrthographicCamera } from "@react-three/drei";
import {
  Vector3,
  type Group,
  type OrthographicCamera as OrthographicCameraImpl,
} from "three";
import {
  CAMERA_FOLLOW_SHARPNESS,
  CAMERA_FULL_ZOOM_WIDTH,
  CAMERA_OFFSET,
  CAMERA_ZOOM,
} from "@/lib/game/officeConfig";
import { PLAYER_START } from "@/lib/game/playerConfig";

const OFFSET = new Vector3(...CAMERA_OFFSET);

export default function CameraController({
  targetRef,
}: {
  targetRef: RefObject<Group | null>;
}) {
  const camera = useRef<OrthographicCameraImpl>(null);
  // Smoothed point on the floor that the camera looks at.
  const focus = useRef(new Vector3(PLAYER_START[0], 0, PLAYER_START[1]));
  // Zoom out on narrow viewports so a useful amount of the room stays visible.
  const width = useThree((state) => state.size.width);
  const zoom = CAMERA_ZOOM * Math.min(1, Math.max(0.6, width / CAMERA_FULL_ZOOM_WIDTH));

  useFrame((_, delta) => {
    const cam = camera.current;
    const target = targetRef.current;
    if (!cam || !target) return;

    const f = focus.current;
    const t = 1 - Math.exp(-CAMERA_FOLLOW_SHARPNESS * delta);
    f.x += (target.position.x - f.x) * t;
    f.z += (target.position.z - f.z) * t;

    cam.position.copy(f).add(OFFSET);
    cam.lookAt(f);
  });

  return (
    <OrthographicCamera
      ref={camera}
      makeDefault
      zoom={zoom}
      near={0.1}
      far={120}
      position={[
        PLAYER_START[0] + CAMERA_OFFSET[0],
        CAMERA_OFFSET[1],
        PLAYER_START[1] + CAMERA_OFFSET[2],
      ]}
    />
  );
}
