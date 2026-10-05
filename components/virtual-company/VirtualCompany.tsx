"use client";

import dynamic from "next/dynamic";

// Three.js needs the DOM/WebGL, so the scene is never rendered on the server.
const CompanyScene = dynamic(() => import("./CompanyScene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-sm font-medium text-slate-500">
      Loading company…
    </div>
  ),
});

export default function VirtualCompany() {
  return (
    <div className="relative h-dvh w-full touch-none overflow-hidden bg-linear-to-b from-[#dcebfa] to-[#c3d9ef]">
      <CompanyScene />
    </div>
  );
}
