import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { BUILDINGS, totalHeight } from "@/lib/virtual-company/buildings";

// Name tags floating above the buildings. The tags are plain DOM in one
// layer over the canvas (BuildingLabelLayer); a component inside the canvas
// (BuildingLabelProjector) moves them to their buildings every frame, fades
// the distant ones and hides any that would overlap a nearer tag.

// Covered lanes between halls are part of the halls either side; they get
// no tag of their own.
const LABELLED = BUILDINGS.filter((building) => building.style.kind !== "vault").map((building) => ({
  id: building.id,
  anchor: new Vector3(building.position[0], totalHeight(building) + 2, building.position[1]),
}));

// Tags further away than this are hidden, so the view isn't cluttered: a
// short range near the ground, the whole site from high up.
const maxDistance = (height: number) => Math.min(900, Math.max(230, height * 10));
// Space kept between tags, in pixels.
const GAP = 3;

// Shared by the two halves: the tag elements, their sizes, and the tag
// being renamed (always shown).
export class LabelRegistry {
  readonly elements = new Map<string, HTMLElement>();
  readonly sizes = new Map<string, [number, number]>();
  pinned: string | null = null;

  pin(id: string | null) {
    this.pinned = id;
  }
}

export function useLabelRegistry(): LabelRegistry {
  return useState(() => new LabelRegistry())[0];
}

const projected = new Vector3();

export function BuildingLabelProjector({ registry }: { registry: LabelRegistry }) {
  useFrame(({ camera, size }) => {
    const { elements, sizes, pinned } = registry;
    if (elements.size === 0) return;
    const limit = maxDistance(camera.position.y);

    // Tags in front of the camera and within range, nearest first.
    const candidates: { id: string; x: number; y: number; distance: number }[] = [];
    for (const label of LABELLED) {
      const element = elements.get(label.id);
      if (!element) continue;
      const distance = camera.position.distanceTo(label.anchor);
      projected.copy(label.anchor).project(camera);
      const onScreen = projected.z < 1 && Math.abs(projected.x) < 1.2 && Math.abs(projected.y) < 1.2;
      if (!onScreen || (distance > limit && label.id !== pinned)) {
        element.style.visibility = "hidden";
        continue;
      }
      candidates.push({
        id: label.id,
        x: ((projected.x + 1) / 2) * size.width,
        y: ((1 - projected.y) / 2) * size.height,
        distance: label.id === pinned ? -1 : distance,
      });
    }
    candidates.sort((a, b) => a.distance - b.distance);

    // Place tags nearest first; skip any that would cover one already placed.
    const placed: [number, number, number, number][] = [];
    for (const { id, x, y, distance } of candidates) {
      const element = elements.get(id)!;
      const near = Math.max(0, 1 - Math.max(0, distance) / limit);
      const scale = 0.75 + near * 0.25;
      const [width, height] = sizes.get(id) ?? [80, 20];
      const box: [number, number, number, number] = [
        x - (width * scale) / 2 - GAP,
        y - height * scale - GAP,
        x + (width * scale) / 2 + GAP,
        y + GAP,
      ];
      const covered = id !== pinned && placed.some((p) => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1]);
      if (covered) {
        element.style.visibility = "hidden";
        continue;
      }
      placed.push(box);
      element.style.visibility = "visible";
      element.style.opacity = id === pinned ? "1" : String(Math.min(1, 0.4 + near * 1.2));
      element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${scale})`;
      element.style.zIndex = id === pinned ? "2" : "1";
    }
  });
  return null;
}

function NameEditor({ initial, onDone }: { initial: string; onDone: (name: string | null) => void }) {
  const [value, setValue] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <input
      ref={input}
      value={value}
      maxLength={60}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => onDone(value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") onDone(value);
        else if (event.key === "Escape") onDone(null);
      }}
      aria-label="Building name"
      className="w-52 rounded-md border-2 border-blue-500 bg-white px-2 py-1 text-center text-xs font-bold text-slate-800 shadow-lg outline-none"
    />
  );
}

// The tags themselves. In edit mode a click on a tag renames the building.
export function BuildingLabelLayer({
  registry,
  editable,
  nameOf,
  onRename,
}: {
  registry: LabelRegistry;
  editable: boolean;
  nameOf: (id: string) => string;
  onRename: (id: string, name: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    registry.pin(editable ? editingId : null);
  }, [registry, editingId, editable]);

  // Tag sizes, for keeping tags apart.
  useEffect(() => {
    const { elements, sizes } = registry;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.building;
        if (id) sizes.set(id, [(entry.target as HTMLElement).offsetWidth, (entry.target as HTMLElement).offsetHeight]);
      }
    });
    for (const element of elements.values()) observer.observe(element);
    return () => observer.disconnect();
  }, [registry]);

  return (
    <div className="pointer-events-none absolute inset-0 z-5 overflow-hidden select-none">
      {LABELLED.map(({ id }) => {
        const name = nameOf(id);
        const editing = editable && editingId === id;
        return (
          <div
            key={id}
            data-building={id}
            ref={(element) => {
              if (element) registry.elements.set(id, element);
              else registry.elements.delete(id);
            }}
            className="absolute left-0 top-0 origin-bottom will-change-transform"
            style={{ visibility: "hidden" }}
          >
            {editing ? (
              <div className="pointer-events-auto">
                <NameEditor
                  initial={name}
                  onDone={(value) => {
                    if (value !== null) onRename(id, value);
                    setEditingId(null);
                  }}
                />
              </div>
            ) : (
              <button
                type="button"
                tabIndex={editable ? 0 : -1}
                title={editable ? "Click to rename" : undefined}
                onClick={() => editable && setEditingId(id)}
                className={`flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-bold leading-none text-white shadow-md backdrop-blur-sm ${
                  editable ? "pointer-events-auto cursor-text ring-1 ring-white/60 hover:bg-blue-600" : ""
                }`}
              >
                {name}
                {editable && (
                  <span aria-hidden className="text-[10px] opacity-70">
                    ✎
                  </span>
                )}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
