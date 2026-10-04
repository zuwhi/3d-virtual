import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group, Mesh, MeshBasicMaterial } from "three";
import type { WorldPoint } from "@/lib/game/grid";

const COLOR = "#4f8ef7";
const RIPPLE_PERIOD = 1.1;

// Shown at the end of the active click-to-move route; hidden once the route
// is finished or cancelled. A steady ring marks the spot while a second ring
// ripples outward from it.
export default function DestinationMarker({
  routeRef,
}: {
  routeRef: RefObject<WorldPoint[]>;
}) {
  const marker = useRef<Group>(null);
  const ripple = useRef<Mesh>(null);
  const rippleMaterial = useRef<MeshBasicMaterial>(null);

  useFrame((state) => {
    const group = marker.current;
    if (!group) return;

    const route = routeRef.current;
    group.visible = route.length > 0;
    if (!group.visible) return;

    const destination = route[route.length - 1];
    group.position.set(destination.x, 0.03, destination.z);

    const progress = (state.clock.elapsedTime % RIPPLE_PERIOD) / RIPPLE_PERIOD;
    ripple.current?.scale.setScalar(1 + progress * 1.3);
    if (rippleMaterial.current) rippleMaterial.current.opacity = 0.6 * (1 - progress);
  });

  return (
    <group ref={marker} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <ringGeometry args={[0.2, 0.26, 32]} />
        <meshBasicMaterial color={COLOR} transparent opacity={0.9} />
      </mesh>
      <mesh>
        <circleGeometry args={[0.08, 20]} />
        <meshBasicMaterial color={COLOR} transparent opacity={0.9} />
      </mesh>
      <mesh ref={ripple}>
        <ringGeometry args={[0.24, 0.28, 32]} />
        <meshBasicMaterial ref={rippleMaterial} color={COLOR} transparent opacity={0.6} />
      </mesh>
    </group>
  );
}
