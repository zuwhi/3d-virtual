import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import type { NpcData } from "@/lib/game/npcData";

export type NpcLabelElements = Map<string, HTMLDivElement>;

// Height above an NPC's floor position that its label is anchored to.
const LABEL_HEIGHT = 1.95;

const anchor = new Vector3();

// Lives inside the Canvas: keeps each label element pinned above its NPC.
// Must be mounted after the camera controller so it sees this frame's camera.
export function NpcLabelProjector({
  npcs,
  labelsRef,
}: {
  npcs: NpcData[];
  labelsRef: RefObject<NpcLabelElements>;
}) {
  // What the labels were last laid out for. NPCs don't move, so the DOM only
  // needs touching when the camera, the viewport or the label set changes.
  const placed = useRef({ x: NaN, z: NaN, width: 0, height: 0, count: 0 });

  useFrame(({ camera, size }) => {
    const last = placed.current;
    const count = labelsRef.current.size;
    if (
      last.x === camera.position.x &&
      last.z === camera.position.z &&
      last.width === size.width &&
      last.height === size.height &&
      last.count === count
    ) {
      return;
    }
    last.x = camera.position.x;
    last.z = camera.position.z;
    last.width = size.width;
    last.height = size.height;
    last.count = count;

    camera.updateMatrixWorld();
    for (const npc of npcs) {
      const element = labelsRef.current.get(npc.id);
      if (!element) continue;
      anchor
        .set(npc.position[0], npc.position[1] + LABEL_HEIGHT, npc.position[2])
        .project(camera);
      const x = (anchor.x * 0.5 + 0.5) * size.width;
      const y = (-anchor.y * 0.5 + 0.5) * size.height;
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  });

  return null;
}

// Lives in the DOM, on top of the Canvas: name tags plus the interaction
// prompt for the NPC the player would talk to.
export default function NpcLabels({
  npcs,
  labelsRef,
  nearestNpcId,
  showPrompt,
  onInteract,
}: {
  npcs: NpcData[];
  labelsRef: RefObject<NpcLabelElements>;
  nearestNpcId: string | null;
  showPrompt: boolean;
  // Clicking or tapping the prompt does the same as pressing the interact key.
  onInteract: () => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none overflow-hidden">
      {npcs.map((npc) => {
        const isNearest = npc.id === nearestNpcId;
        const promptVisible = isNearest && showPrompt;
        return (
          <div
            key={npc.id}
            ref={(element) => {
              if (element) labelsRef.current.set(npc.id, element);
              else labelsRef.current.delete(npc.id);
            }}
            className={`absolute left-0 top-0 flex flex-col items-center gap-1.5 whitespace-nowrap ${
              isNearest ? "z-10" : ""
            }`}
            // Parked off-screen until the projector places it.
            style={{ transform: "translate(-9999px, -9999px)" }}
          >
            <button
              type="button"
              tabIndex={promptVisible ? 0 : -1}
              aria-hidden={!promptVisible}
              onClick={onInteract}
              className={`flex items-center gap-1.5 rounded-lg bg-slate-900/90 py-1 pl-1 pr-2.5 text-xs font-semibold text-white shadow-lg transition duration-200 ${
                promptVisible
                  ? "pointer-events-auto animate-prompt-float opacity-100"
                  : "translate-y-1 opacity-0"
              }`}
            >
              <kbd className="rounded-md border-b-2 border-slate-300 bg-white px-1.5 py-0.5 font-sans text-[11px] font-bold leading-none text-slate-900">
                E
              </kbd>
              Interact
            </button>
            <div
              className={`flex items-center gap-1.5 rounded-full border py-0.5 pl-1.5 pr-2.5 text-[11px] font-semibold shadow-sm transition-colors duration-200 ${
                isNearest
                  ? "border-amber-400 bg-amber-300 text-slate-900"
                  : "border-white/60 bg-white/85 text-slate-700"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full ring-1 ring-black/10"
                style={{ backgroundColor: npc.appearance.shirt }}
              />
              {npc.name}
              {npc.aiEmployeeId && (
                <span className="rounded bg-indigo-500 px-1 text-[9px] font-bold leading-4 text-white">
                  AI
                </span>
              )}
              {isNearest && (
                <span className="font-medium text-slate-700/80">· {npc.role}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
