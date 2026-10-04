import { memo, useRef } from "react";
import type { Mesh } from "three";
import type { NpcData } from "@/lib/game/npcData";
import Character, {
  type CharacterPalette,
  type CharacterParts,
} from "./Character";

const DEFAULT_SKIN = "#f6c9a4";
const PANTS = "#3d4654";
const SHOES = "#2c3440";
const HIGHLIGHT_COLOR = "#ffc857";

// Arm angles for a seated figure: reaching to the keyboard vs resting in the lap.
const TYPING_ARM_ANGLE = -0.95;
const RESTING_ARM_ANGLE = -0.35;

// Stable per-NPC offset so the animations don't run in sync.
function phaseOf(id: string) {
  let sum = 0;
  for (const char of id) sum += char.charCodeAt(0);
  return sum % 17;
}

function NPC({
  data,
  highlighted,
}: {
  data: NpcData;
  // True while this is the NPC the player would talk to.
  highlighted: boolean;
}) {
  const { appearance, activity } = data;
  const ring = useRef<Mesh>(null);

  const palette: CharacterPalette = {
    skin: appearance.skin ?? DEFAULT_SKIN,
    hair: appearance.hair,
    shirt: appearance.shirt,
    pants: PANTS,
    shoes: SHOES,
  };

  const animate = ({ head, leftArm, rightArm, upperBody }: CharacterParts, time: number) => {
    const t = time + phaseOf(data.id);

    if (activity === "working") {
      // Typing: uneven taps from each hand, leaning slightly toward the
      // screen, with the odd glance down at the keyboard.
      leftArm.rotation.x = TYPING_ARM_ANGLE + Math.sin(t * 9) * Math.sin(t * 2.3) * 0.07;
      rightArm.rotation.x = TYPING_ARM_ANGLE + Math.sin(t * 11 + 1) * Math.sin(t * 1.7) * 0.07;
      upperBody.rotation.x = 0.05 + Math.sin(t * 0.6) * 0.015;
      upperBody.rotation.z = 0;
      head.rotation.set(0.05 + Math.max(0, Math.sin(t * 0.45)) * 0.14, Math.sin(t * 0.3) * 0.06, 0);
    } else {
      // Idle: leaning back with hands in the lap, slowly looking around.
      leftArm.rotation.x = RESTING_ARM_ANGLE;
      rightArm.rotation.x = RESTING_ARM_ANGLE;
      upperBody.rotation.x = -0.05;
      upperBody.rotation.z = Math.sin(t * 0.4) * 0.025;
      head.rotation.set(Math.sin(t * 0.33) * 0.05, Math.sin(t * 0.5) * 0.45, 0);
    }
    upperBody.position.y = Math.sin(t * 1.8) * 0.008;

    if (highlighted && ring.current) {
      ring.current.scale.setScalar(1 + Math.sin(time * 4) * 0.05);
    }
  };

  return (
    <group position={data.position}>
      <group rotation={[0, data.rotation, 0]}>
        <Character palette={palette} animate={animate} seated longHair={appearance.longHair} />
      </group>

      <mesh ref={ring} visible={highlighted} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.52, 0.6, 32]} />
        <meshBasicMaterial color={HIGHLIGHT_COLOR} transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

export default memo(NPC);
