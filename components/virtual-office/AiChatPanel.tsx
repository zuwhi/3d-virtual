import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  getSession,
  retryLastMessage,
  sendMessage,
  subscribe,
} from "@/lib/ai/chatSessions";
import type { AiEmployeeProfile } from "@/lib/ai/employeeProfiles";
import { MAX_MESSAGE_LENGTH } from "@/lib/ai/types";
import { formatFileSize } from "@/lib/documents/types";
import type { NpcData } from "@/lib/game/npcData";
import DocumentTools from "./DocumentTools";

const DEFAULT_SKIN = "#f6c9a4";

// Blocky portrait in the NPC's own colours, so the panel reads as the same
// person who is sitting at the desk.
function Avatar({ appearance }: { appearance: NpcData["appearance"] }) {
  const { hair, shirt, skin = DEFAULT_SKIN, longHair } = appearance;
  return (
    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-sky-100 ring-1 ring-black/5">
      {longHair && (
        <span className="absolute left-[18%] top-[20%] h-[58%] w-[64%] rounded-sm" style={{ backgroundColor: hair }} />
      )}
      <span className="absolute bottom-0 left-[14%] h-[30%] w-[72%] rounded-t-md" style={{ backgroundColor: shirt }} />
      <span className="absolute left-[26%] top-[24%] h-[48%] w-[48%] rounded-[3px]" style={{ backgroundColor: skin }} />
      <span className="absolute left-[22%] top-[14%] h-[20%] w-[56%] rounded-t-[4px]" style={{ backgroundColor: hair }} />
      <span className="absolute left-[36%] top-[44%] h-[10%] w-[7%] bg-slate-800" />
      <span className="absolute right-[36%] top-[44%] h-[10%] w-[7%] bg-slate-800" />
    </div>
  );
}

function TypingIndicator({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-1 self-start rounded-2xl rounded-tl-md bg-slate-100 px-3.5 py-3" role="status">
      <span className="sr-only">{name} is typing</span>
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </div>
  );
}

// Side panel for talking to an AI employee. It is driven entirely by the
// employee profile and the NPC it belongs to; nothing here is specific to one
// employee. Conversation state lives in chatSessions, so typing and incoming
// replies re-render this panel only, never the 3D scene.
export default function AiChatPanel({
  employee,
  npc,
  onClose,
}: {
  employee: AiEmployeeProfile;
  npc: NpcData;
  onClose: () => void;
}) {
  const session = useSyncExternalStore(subscribe, () => getSession(employee));
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, []);

  // Keep the newest message in view.
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [session.entries.length, session.sending, session.error]);

  const canSend = draft.trim() !== "" && !session.sending;
  const submit = () => {
    if (!canSend) return;
    sendMessage(employee, draft);
    setDraft("");
  };

  return (
    <aside
      role="dialog"
      aria-label={`Chat with ${employee.name}`}
      className="absolute bottom-3 right-3 top-3 z-20 flex w-[380px] max-w-[calc(100%-1.5rem)] animate-panel-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-xl backdrop-blur"
    >
      <header className="flex items-center gap-3 border-b border-slate-200/80 px-4 py-3">
        <Avatar appearance={npc.appearance} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold leading-tight text-slate-900">{employee.name}</p>
          <p className="truncate text-xs font-medium text-slate-500">{employee.role}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <span
              className={`h-2 w-2 rounded-full ${session.sending ? "animate-pulse bg-amber-400" : "bg-emerald-400"}`}
            />
            {session.sending ? "Typing…" : "Ready"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg leading-none text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
        >
          ×
        </button>
      </header>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {session.entries.map((entry) => {
          const fromUser = entry.role === "user";
          return (
            <div key={entry.id} className={`flex max-w-[88%] flex-col gap-1 ${fromUser ? "self-end" : "self-start"}`}>
              <span className={`text-[11px] font-semibold text-slate-400 ${fromUser ? "self-end" : ""}`}>
                {fromUser ? "You" : employee.name}
              </span>
              <p
                className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                  fromUser
                    ? "rounded-tr-md bg-blue-500 text-white"
                    : entry.tone === "error"
                      ? "rounded-tl-md border border-amber-200 bg-amber-50 text-amber-900"
                      : "rounded-tl-md bg-slate-100 text-slate-800"
                }`}
              >
                {entry.content}
              </p>
              {entry.downloads?.map((file) => (
                <a
                  key={file.id}
                  href={`/api/document/download/${file.id}`}
                  download={file.name}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-50"
                >
                  <span className="rounded bg-blue-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                    {file.kind}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{file.name}</span>
                  <span className="shrink-0 font-medium text-slate-400">{formatFileSize(file.size)}</span>
                  <span className="shrink-0 text-blue-600">Download</span>
                </a>
              ))}
            </div>
          );
        })}

        {session.sending && <TypingIndicator name={employee.name} />}

        {session.error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900"
          >
            <span>{session.error}</span>
            <button
              type="button"
              onClick={() => retryLastMessage(employee)}
              className="shrink-0 rounded-md bg-white px-2 py-1 font-semibold text-amber-900 shadow-sm ring-1 ring-amber-200 transition-colors hover:bg-amber-100"
            >
              Retry
            </button>
          </div>
        )}
        <div ref={bottom} />
      </div>

      {employee.tools === "documents" && <DocumentTools employee={employee} />}

      <form
        className="flex items-end gap-2 border-t border-slate-200/80 p-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <textarea
          ref={input}
          value={draft}
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder="Tulis pesan…"
          aria-label={`Message ${employee.name}`}
          onChange={(event) => {
            setDraft(event.target.value);
            // Grow with the text, up to the max height set below.
            event.target.style.height = "auto";
            event.target.style.height = `${event.target.scrollHeight}px`;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
              event.currentTarget.style.height = "auto";
            }
          }}
          className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-blue-400"
        />
        <button
          type="submit"
          disabled={!canSend}
          className="h-10 shrink-0 rounded-xl bg-blue-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
        >
          Send
        </button>
      </form>
    </aside>
  );
}
