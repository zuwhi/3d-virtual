import type { ReactNode } from "react";
import Link from "next/link";
import type { ExploreMode } from "./ExplorerControls";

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

const pill =
  "pointer-events-auto rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm backdrop-blur transition-colors";
const idle = "bg-white/80 text-slate-700 hover:bg-white";
const active = "bg-blue-500 text-white";

export default function CompanyHud({
  mode,
  firstPerson,
  onToggleMode,
  onToggleView,
}: {
  mode: ExploreMode;
  firstPerson: boolean;
  onToggleMode: () => void;
  onToggleView: () => void;
}) {
  const flying = mode === "fly";
  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2 sm:left-4 sm:top-4">
        <div className="flex items-center gap-2 rounded-full bg-white/80 py-1.5 pl-2.5 pr-3.5 shadow-sm backdrop-blur">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-500 ring-2 ring-blue-500/30" />
          <h1 className="text-sm font-bold tracking-tight text-slate-800">Virtual Company</h1>
        </div>
        <button type="button" onClick={onToggleMode} aria-pressed={flying} className={`${pill} ${flying ? active : idle}`}>
          {flying ? "Back to ground" : "Free camera"}
        </button>
        {!flying && (
          <button type="button" onClick={onToggleView} aria-pressed={firstPerson} className={`${pill} ${idle}`}>
            {firstPerson ? "Third person" : "First person"}
          </button>
        )}
        <Link href="/" className={`${pill} ${idle}`}>
          Virtual Office →
        </Link>
      </div>

      <div className="absolute bottom-3 left-3 hidden rounded-xl bg-white/80 px-3 py-2.5 text-xs shadow-sm backdrop-blur sm:bottom-4 sm:left-4 sm:block">
        <ul className="flex flex-col gap-1.5">
          <Control
            keys={
              <>
                <Key>W</Key>
                <Key>A</Key>
                <Key>S</Key>
                <Key>D</Key>
              </>
            }
            action={flying ? "Fly" : "Walk"}
          />
          <Control
            keys={
              <>
                <Key>Mouse</Key>
                <span className="px-0.5">/</span>
                <Key>←</Key>
                <Key>→</Key>
              </>
            }
            action="Look around"
          />
          {flying ? (
            <Control
              keys={
                <>
                  <Key>Space</Key>
                  <span className="px-0.5">/</span>
                  <Key>Q</Key>
                </>
              }
              action="Up / down"
            />
          ) : (
            <Control keys={<Key>Scroll</Key>} action="Camera distance" />
          )}
          <Control keys={<Key>Shift</Key>} action={flying ? "Faster" : "Run"} />
          {!flying && <Control keys={<Key>V</Key>} action="First / third person" />}
          <Control keys={<Key>F</Key>} action={flying ? "Back to ground" : "Free camera"} />
        </ul>
        <p className="mt-2 border-t border-slate-200 pt-1.5 text-[11px] text-slate-500">
          Click the view to look with the mouse · Esc to release
        </p>
      </div>
    </div>
  );
}
