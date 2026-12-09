import type { RefObject } from "react";
import type { BuildingData } from "@/lib/virtual-company/buildings";
import { SITE } from "@/lib/virtual-company/companyConfig";
import { GATE, MONUMENT, PARKING_OUTLINE, ROADS, SIDE_GATE, SITE_OUTLINE, southFenceZ } from "@/lib/virtual-company/siteLayout";

const WIDTH = SITE.maxX - SITE.minX;
const DEPTH = SITE.maxZ - SITE.minZ;

// SVG rotates clockwise for positive angles; the scene's rotation is
// anticlockwise seen from above.
const svgRotation = (radians = 0) => (-radians * 180) / Math.PI;

const FILL: Record<BuildingData["style"]["kind"], string> = {
  hall: "#3f7dc0",
  vault: "#8fb9e3",
  canopy: "#e2e8f0",
  office: "#475569",
  courtyard: "#475569",
  treatment: "#64748b",
  kiosk: "#475569",
  parking: "#8fb3dc",
};

// Plan view of the site with north up: the fenced grounds, roads and every
// building drawn from its footprint, plus an arrow for the visitor showing
// which way they face.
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
          className="absolute inset-0 h-full w-full overflow-visible"
        >
          <polygon points={SITE_OUTLINE.map((point) => point.join(",")).join(" ")} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={1.2} />
          <polygon points={PARKING_OUTLINE.map((point) => point.join(",")).join(" ")} fill="#dbe7d3" stroke="#94a3b8" strokeWidth={1.2} />
          {ROADS.map((road) => (
            <rect
              key={`${road.x},${road.z}`}
              x={-road.width / 2}
              y={-road.depth / 2}
              width={road.width}
              height={road.depth}
              transform={`translate(${road.x} ${road.z}) rotate(${svgRotation(road.rotation)})`}
              fill="#b6bcc6"
            />
          ))}
          {/* Gate opening in the south fence */}
          <line
            x1={GATE.minX}
            y1={southFenceZ(GATE.minX)}
            x2={GATE.maxX}
            y2={southFenceZ(GATE.maxX)}
            stroke="#f97316"
            strokeWidth={4}
          />
          {/* Side gate, and the monument up its drive */}
          <line
            x1={SIDE_GATE.minX}
            y1={southFenceZ(SIDE_GATE.minX)}
            x2={SIDE_GATE.maxX}
            y2={southFenceZ(SIDE_GATE.maxX)}
            stroke="#f97316"
            strokeWidth={4}
          />
          <circle cx={MONUMENT.x} cy={MONUMENT.z} r={2.6} fill="#ffffff" stroke="#1e3767" strokeWidth={1} />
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
                transform={`translate(${building.position[0]} ${building.position[1]}) rotate(${svgRotation(building.rotation)})`}
                fill={FILL[building.style.kind]}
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
