"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { KeyboardControls } from "@react-three/drei";
import type { Group } from "three";
import { OFFICE_GRID } from "@/lib/game/collision";
import type { WorldPoint } from "@/lib/game/grid";
import { getAiEmployeeProfile } from "@/lib/ai/employeeProfiles";
import { NPCS, type NpcData } from "@/lib/game/npcData";
import { planRoute } from "@/lib/game/pathfinding";
import {
  INTERACT_KEY,
  INTERACTION_DISTANCE,
  KEYBOARD_MAP,
} from "@/lib/game/playerConfig";
import AiChatPanel from "./AiChatPanel";
import CameraController from "./CameraController";
import DestinationMarker from "./DestinationMarker";
import DialogueBox from "./DialogueBox";
import Hud from "./Hud";
import NPC from "./NPC";
import NpcLabels, {
  NpcLabelProjector,
  type NpcLabelElements,
} from "./NpcLabels";
import OfficeFurniture from "./OfficeFurniture";
import OfficeRoom from "./OfficeRoom";
import Player from "./Player";

interface DialogueState {
  npcId: string;
  line: number;
}

function World({
  npcs,
  labelsRef,
  nearestNpcId,
  conversing,
  onNearestNpcChange,
}: {
  npcs: NpcData[];
  labelsRef: RefObject<NpcLabelElements>;
  nearestNpcId: string | null;
  conversing: boolean;
  onNearestNpcChange: (id: string | null) => void;
}) {
  const playerRef = useRef<Group>(null);
  // Remaining click-to-move waypoints. The player consumes them from the
  // front; an empty array means there is no active route.
  const routeRef = useRef<WorldPoint[]>([]);
  const reportedNearest = useRef<string | null>(null);

  // Stable between renders so the memoised room doesn't re-render whenever
  // the nearest NPC changes.
  const handleFloorClick = useCallback(
    (point: WorldPoint) => {
      const player = playerRef.current;
      if (!player || conversing) return;
      routeRef.current = planRoute(player.position, point, OFFICE_GRID);
    },
    [conversing],
  );

  // Track the closest NPC within interaction range; only notify on change.
  useFrame(() => {
    const player = playerRef.current;
    if (!player) return;

    let nearest: string | null = null;
    let nearestDistance = INTERACTION_DISTANCE;
    for (const npc of npcs) {
      const distance = Math.hypot(
        npc.position[0] - player.position.x,
        npc.position[2] - player.position.z,
      );
      if (distance <= nearestDistance) {
        nearestDistance = distance;
        nearest = npc.id;
      }
    }

    if (nearest !== reportedNearest.current) {
      reportedNearest.current = nearest;
      onNearestNpcChange(nearest);
    }
  });

  return (
    <>
      {/* Cool sky fill plus a warm sun. Intensities are tuned for the
          untone-mapped (`flat`) canvas; the page gradient shows behind it. */}
      <hemisphereLight args={["#f3f8ff", "#ead9bd", 1.15]} />
      <ambientLight intensity={0.4} />
      <directionalLight
        castShadow
        color="#fff3df"
        position={[9, 18, 11]}
        intensity={1.45}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={6}
      >
        <orthographicCamera attach="shadow-camera" args={[-18, 18, 14, -14, 1, 50]} />
      </directionalLight>

      <CameraController targetRef={playerRef} />
      <NpcLabelProjector npcs={npcs} labelsRef={labelsRef} />
      <OfficeRoom onFloorClick={handleFloorClick} />
      <OfficeFurniture />
      {npcs.map((npc) => (
        <NPC key={npc.id} data={npc} highlighted={npc.id === nearestNpcId} />
      ))}
      <DestinationMarker routeRef={routeRef} />
      <Player playerRef={playerRef} routeRef={routeRef} frozen={conversing} />
    </>
  );
}

export default function OfficeScene() {
  const npcs = NPCS;
  const [nearestNpcId, setNearestNpcId] = useState<string | null>(null);
  const [dialogue, setDialogue] = useState<DialogueState | null>(null);
  // Label DOM elements by NPC id, positioned from inside the Canvas.
  const labelsRef = useRef<NpcLabelElements>(new Map());
  // The NPC whose AI chat panel is open, if any.
  const [chatNpcId, setChatNpcId] = useState<string | null>(null);
  const speaker = dialogue && npcs.find((npc) => npc.id === dialogue.npcId);
  const chatNpc = npcs.find((npc) => npc.id === chatNpcId);
  const chatEmployee = chatNpc?.aiEmployeeId
    ? getAiEmployeeProfile(chatNpc.aiEmployeeId)
    : undefined;
  // While talking to anyone, the game ignores movement and floor clicks.
  const conversing = dialogue !== null || chatNpcId !== null;

  // Interact: with an AI employee it opens the chat panel; with anyone else it
  // starts the scripted dialogue, steps through its lines and closes after
  // the last one.
  const interact = () => {
    if (chatNpcId) return;
    if (dialogue) {
      const lines = npcs.find((npc) => npc.id === dialogue.npcId)?.dialogue ?? [];
      setDialogue(dialogue.line < lines.length - 1 ? { ...dialogue, line: dialogue.line + 1 } : null);
      return;
    }
    const npc = npcs.find((candidate) => candidate.id === nearestNpcId);
    if (!npc) return;
    if (npc.aiEmployeeId) setChatNpcId(npc.id);
    else setDialogue({ npcId: npc.id, line: 0 });
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.code === "Escape") {
        setDialogue(null);
        setChatNpcId(null);
        return;
      }
      // Typing "e" into the chat box must not count as the interact key.
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (event.code === INTERACT_KEY && !typing) interact();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <KeyboardControls map={KEYBOARD_MAP}>
      <Canvas shadows="percentage" flat dpr={[1, 2]}>
        <World
          npcs={npcs}
          labelsRef={labelsRef}
          nearestNpcId={nearestNpcId}
          conversing={conversing}
          onNearestNpcChange={setNearestNpcId}
        />
      </Canvas>
      <NpcLabels
        npcs={npcs}
        labelsRef={labelsRef}
        nearestNpcId={nearestNpcId}
        showPrompt={!conversing}
        onInteract={interact}
      />
      <Hud dimmed={conversing} />
      {dialogue && speaker && (
        <DialogueBox
          key={speaker.id}
          npc={speaker}
          line={dialogue.line}
          onNext={interact}
          onClose={() => setDialogue(null)}
        />
      )}
      {chatNpc && chatEmployee && (
        <AiChatPanel
          key={chatEmployee.id}
          employee={chatEmployee}
          npc={chatNpc}
          onClose={() => setChatNpcId(null)}
        />
      )}
    </KeyboardControls>
  );
}
