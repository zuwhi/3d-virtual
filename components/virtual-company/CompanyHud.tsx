import { useState, type ReactNode } from "react";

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
  labelsVisible,
  editing,
  nearbyName,
  insideName,
  onEnter,
  onLeave,
  onToggleLabels,
  onToggleEditing,
  notice,
  onDismissNotice,
}: {
  labelsVisible: boolean;
  editing: boolean;
  // Building the camera can go into, and the one they are inside.
  nearbyName: string | null;
  insideName: string | null;
  onEnter: () => void;
  onLeave: () => void;
  onToggleLabels: () => void;
  onToggleEditing: () => void;
  // A problem saving or loading names and pictures, shown until dismissed.
  notice: string | null;
  onDismissNotice: () => void;
}) {
  const [controlsOpen, setControlsOpen] = useState(false);
  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2 sm:left-4 sm:top-4">
        <div className="flex items-center gap-2 rounded-full bg-white/80 py-1.5 pl-2.5 pr-3.5 shadow-sm backdrop-blur">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-500 ring-2 ring-blue-500/30" />
          <h1 className="text-sm font-bold tracking-tight text-slate-800">Virtual Company</h1>
        </div>
        {!editing && !insideName && (
          <button type="button" onClick={onToggleLabels} aria-pressed={labelsVisible} className={`${pill} ${idle}`}>
            {labelsVisible ? "Hide names" : "Show names"}
          </button>
        )}
        <button type="button" onClick={onToggleEditing} aria-pressed={editing} className={`${pill} ${editing ? active : idle}`}>
          {editing ? "Done editing" : "Edit names & pictures"}
        </button>
      </div>

      {notice && (
        <div className="absolute inset-x-0 top-16 flex justify-center px-3 sm:top-4">
          <div role="alert" className="pointer-events-auto flex max-w-md items-center gap-3 rounded-full bg-red-600/90 py-1.5 pl-4 pr-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur">
            <span>{notice}</span>
            <button type="button" onClick={onDismissNotice} className="rounded-full bg-white/15 px-2.5 py-1 hover:bg-white/25" aria-label="Dismiss">
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Going in and out of buildings. */}
      {(insideName || nearbyName) && (
        <div className="absolute inset-x-0 bottom-20 flex justify-center sm:bottom-6">
          {insideName ? (
            <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-slate-900/80 py-1.5 pl-4 pr-1.5 text-sm text-white shadow-lg backdrop-blur">
              <span>
                Inside <b>{insideName}</b>
              </span>
              <button type="button" onClick={onLeave} className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold hover:bg-white/25">
                Leave <Key>E</Key>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onEnter}
              className="pointer-events-auto flex items-center gap-2 rounded-full bg-blue-600/90 py-1.5 pl-4 pr-2 text-sm font-semibold text-white shadow-lg backdrop-blur hover:bg-blue-600"
            >
              Go inside {nearbyName} <Key>E</Key>
            </button>
          )}
        </div>
      )}

      {/* Controls help: hidden until asked for. Sits right of Next's dev indicator. */}
      <div className="absolute bottom-3 left-16 hidden flex-col items-start gap-2 sm:bottom-4 sm:flex">
        {controlsOpen && (
          <div className="pointer-events-auto rounded-xl bg-white/80 px-3 py-2.5 text-xs shadow-sm backdrop-blur">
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
                action="Fly"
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
              <Control keys={<Key>Scroll</Key>} action="Forward / back" />
              <Control keys={<Key>Shift</Key>} action="Faster" />
              <Control keys={<Key>E</Key>} action="Go inside / leave a building" />
              <Control keys={<Key>L</Key>} action="Building names" />
              <Control keys={<Key>P</Key>} action="Edit names & pictures" />
              <Control keys={<Key>M</Key>} action="Performance stats" />
            </ul>
            <p className="mt-2 border-t border-slate-200 pt-1.5 text-[11px] text-slate-500">
              {editing
                ? "Drop an image on a wall · drag pictures to move them"
                : "Click the view to look with the mouse · Esc to release"}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={() => setControlsOpen((open) => !open)}
          aria-expanded={controlsOpen}
          className={`${pill} ${controlsOpen ? active : idle}`}
        >
          {controlsOpen ? "Hide controls" : "Controls"}
        </button>
      </div>
    </div>
  );
}
