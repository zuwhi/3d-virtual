import type { ReactNode } from "react";
import Link from "next/link";

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-6 items-center justify-center rounded-md border border-b-2 border-slate-300 bg-white px-1.5 py-0.5 font-sans text-[11px] font-bold leading-none text-slate-700">
      {children}
    </kbd>
  );
}

function Control({ keys, action }: { keys: ReactNode; action: string }) {
  return (
    <li className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-1 text-slate-400">{keys}</span>
      <span className="font-semibold text-slate-600">{action}</span>
    </li>
  );
}

// `dimmed` hides the controls on narrow screens, where they would sit under
// the dialogue box.
export default function Hud({ dimmed }: { dimmed: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2 sm:left-4 sm:top-4">
        <div className="flex items-center gap-2 rounded-full bg-white/80 py-1.5 pl-2.5 pr-3.5 shadow-sm backdrop-blur">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-emerald-400/30" />
          <h1 className="text-sm font-bold tracking-tight text-slate-800">Virtual Office</h1>
        </div>
        <Link
          href="/virtual-company"
          className="pointer-events-auto rounded-full bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur transition-colors hover:bg-white"
        >
          Virtual Company →
        </Link>
      </div>

      <div
        className={`absolute bottom-3 left-3 rounded-xl bg-white/80 px-3 py-2.5 text-xs shadow-sm backdrop-blur transition-opacity duration-200 sm:bottom-4 sm:left-4 ${
          dimmed ? "opacity-0 lg:opacity-100" : "opacity-100"
        }`}
      >
        {/* Keyboard + mouse */}
        <ul className="hidden flex-col gap-1.5 sm:flex">
          <Control
            keys={
              <>
                <Key>W</Key>
                <Key>A</Key>
                <Key>S</Key>
                <Key>D</Key>
                <span className="px-0.5">/</span>
                <Key>↑</Key>
                <Key>←</Key>
                <Key>↓</Key>
                <Key>→</Key>
              </>
            }
            action="Move"
          />
          <Control keys={<Key>Click</Key>} action="Move" />
          <Control keys={<Key>E</Key>} action="Interact" />
        </ul>
        {/* Touch */}
        <ul className="flex flex-col gap-1.5 sm:hidden">
          <Control keys={<Key>Tap floor</Key>} action="Move" />
          <Control keys={<Key>Tap prompt</Key>} action="Interact" />
        </ul>
      </div>
    </div>
  );
}
