"use client";

import dynamic from "next/dynamic";

// Three.js needs the DOM/WebGL, so the scene is never rendered on the server.
const OfficeScene = dynamic(() => import("./OfficeScene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-sm font-medium text-slate-500">
      Loading office…
    </div>
  ),
});

export default function VirtualOffice() {
  return (
    <div className="relative h-dvh w-full touch-none overflow-hidden bg-linear-to-b from-[#e8f1fb] to-[#cbdcf0]">
      <OfficeScene />
    </div>
  );
}
