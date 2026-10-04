import type { NpcData } from "@/lib/game/npcData";

export default function DialogueBox({
  npc,
  line,
  onNext,
  onClose,
}: {
  npc: NpcData;
  // Index into npc.dialogue of the line being shown.
  line: number;
  onNext: () => void;
  onClose: () => void;
}) {
  const isLastLine = line >= npc.dialogue.length - 1;

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3 sm:bottom-6 sm:px-4">
      <div
        role="dialog"
        aria-label={`Conversation with ${npc.name}`}
        className="pointer-events-auto w-full max-w-md animate-dialogue-in rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-xl backdrop-blur"
      >
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <p className="text-base font-bold text-slate-900">{npc.name}</p>
            <p className="text-xs font-medium text-slate-500">{npc.role}</p>
          </div>
          {npc.dialogue.length > 1 && (
            <p className="text-xs tabular-nums text-slate-400">
              {line + 1} / {npc.dialogue.length}
            </p>
          )}
        </div>

        <p className="mt-4 min-h-12 text-sm leading-relaxed text-slate-700">
          &ldquo;{npc.dialogue[line]}&rdquo;
        </p>

        <div className="mt-4 flex items-center justify-end gap-2 sm:justify-between">
          <p className="hidden text-[11px] text-slate-400 sm:block">E: continue · Esc: close</p>
          <div className="flex gap-2">
            {!isLastLine && (
              <button
                type="button"
                onClick={onNext}
                className="rounded-lg bg-blue-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-600"
              >
                Next
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
