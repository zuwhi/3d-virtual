import type { RefObject } from "react";
import type { BuildingData } from "@/lib/virtual-company/buildings";
import { SITE } from "@/lib/virtual-company/companyConfig";
import { GATE, ROADS } from "@/lib/virtual-company/siteLayout";

const WIDTH = SITE.maxX - SITE.minX;
const DEPTH = SITE.maxZ - SITE.minZ;

// Plan view of the site with north up: roads and every building drawn from
// its footprint, plus an arrow for the visitor showing which way they face.
export default function CompanyMinimap({
  buildings,
  playerDotRef,
}: {
  buildings: BuildingData[];
  // Positioned and turned every frame from inside the Canvas.
  playerDotRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div className="pointer-events-none absolute bottom-3 right-3 z-10 hidden select-none rounded-xl bg-white/85 p-2 shadow-sm backdrop-blur sm:bottom-4 sm:right-4 md:block">
      <div className="mb-1 flex items-center justify-between px-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
        <span>Site map</span>
        <span>N ↑</span>
      </div>
      <div className="relative w-44 lg:w-52" style={{ aspectRatio: `${WIDTH} / ${DEPTH}` }}>
        <svg
          viewBox={`${SITE.minX} ${SITE.minZ} ${WIDTH} ${DEPTH}`}
          className="absolute inset-0 h-full w-full rounded-md bg-slate-200"
        >
          {ROADS.map((road) => (
            <rect
              key={`${road.x},${road.z}`}
              x={road.x - road.width / 2}
              y={road.z - road.depth / 2}
              width={road.width}
              height={road.depth}
              fill="#b6bcc6"
            />
          ))}
          {/* Gate opening in the south fence */}
          <rect x={GATE.minX} y={SITE.maxZ - 3} width={GATE.maxX - GATE.minX} height={3} fill="#f97316" />
          {buildings.map((building) => {
            const [width, depth] = building.size;
            return (
              <rect
                key={building.id}
                x={-width / 2}
                y={-depth / 2}
                width={width}
                height={depth}
                rx={1}
                // SVG rotates clockwise for positive angles; the scene's
                // rotation is anticlockwise seen from above.
                transform={`translate(${building.position[0]} ${building.position[1]}) rotate(${
                  (-(building.rotation ?? 0) * 180) / Math.PI
                })`}
                fill={building.style.kind === "hall" ? "#3f7dc0" : "#475569"}
                stroke="#ffffff"
                strokeWidth={0.8}
              />
            );
          })}
        </svg>
        <div
          ref={playerDotRef}
          className="absolute h-0 w-0 border-x-[5px] border-b-[11px] border-x-transparent border-b-orange-500 drop-shadow"
          style={{ left: "50%", top: "50%" }}
        />
      </div>
    </div>
  );
}
