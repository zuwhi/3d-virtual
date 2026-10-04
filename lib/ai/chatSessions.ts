import type { DocumentFileInfo } from "../documents/types";
import type { AiEmployeeProfile } from "./employeeProfiles";
import {
  MAX_HISTORY_MESSAGES,
  MAX_MESSAGE_LENGTH,
  OFFICE_NOTE_PREFIX,
  type ChatApiRequest,
  type ChatApiResponse,
  type ChatMessage,
} from "./types";

// Browser-side conversation state, one session per AI employee. It lives
// outside React so a conversation survives closing and reopening the panel,
// and a reply that arrives after the panel closed is not lost. Nothing is
// persisted: reloading the page starts fresh.

export interface ChatEntry extends ChatMessage {
  id: number;
  // Shown in the panel but not sent to the server as written: the opening
  // greeting, and entries the application adds for document tool runs.
  local?: boolean;
  // For local entries: what the AI employee is told happened, in place of the
  // text shown. This is how it learns the real outcome of a tool run.
  note?: string;
  // Generated files offered for download under the entry.
  downloads?: DocumentFileInfo[];
  tone?: "error";
}

export interface ChatSession {
  entries: ChatEntry[];
  sending: boolean;
  // Friendly message for the last failed send; cleared on the next attempt.
  error: string | null;
}

const CLIENT_TIMEOUT_MS = 60_000;

const sessions = new Map<string, ChatSession>();
const listeners = new Set<() => void>();
let nextEntryId = 1;

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSession(employee: AiEmployeeProfile): ChatSession {
  let session = sessions.get(employee.id);
  if (!session) {
    session = {
      entries: [{ id: nextEntryId++, role: "assistant", content: employee.greeting, local: true }],
      sending: false,
      error: null,
    };
    sessions.set(employee.id, session);
  }
  return session;
}

function update(employee: AiEmployeeProfile, changes: Partial<ChatSession>) {
  sessions.set(employee.id, { ...getSession(employee), ...changes });
  listeners.forEach((listener) => listener());
}

// Sends the conversation so far and appends the reply (or records an error).
async function requestReply(employee: AiEmployeeProfile) {
  update(employee, { sending: true, error: null });

  const history = getSession(employee)
    .entries.flatMap((entry): ChatMessage[] => {
      if (entry.note) {
        const content = `${OFFICE_NOTE_PREFIX} ${entry.note}`.slice(0, MAX_MESSAGE_LENGTH);
        return [{ role: "user", content }];
      }
      return entry.local ? [] : [{ role: entry.role, content: entry.content }];
    })
    .slice(-MAX_HISTORY_MESSAGES);
  const request: ChatApiRequest = { employeeId: employee.id, messages: history };

  let content: string | null = null;
  let error = `Sorry, ${employee.name} is currently unavailable. Please try again.`;
  try {
    const response = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS),
    });
    const data = (await response.json()) as ChatApiResponse;
    if ("message" in data && typeof data.message?.content === "string") {
      content = data.message.content;
    } else if ("error" in data && typeof data.error === "string") {
      error = data.error;
    }
  } catch {
    // Offline, timed out or an unreadable response: keep the generic message.
  }

  const { entries } = getSession(employee);
  if (content !== null) {
    update(employee, {
      entries: [...entries, { id: nextEntryId++, role: "assistant", content }],
      sending: false,
    });
  } else {
    update(employee, { sending: false, error });
  }
}

export function sendMessage(employee: AiEmployeeProfile, text: string) {
  const content = text.trim().slice(0, MAX_MESSAGE_LENGTH);
  const session = getSession(employee);
  if (!content || session.sending) return;

  update(employee, {
    entries: [...session.entries, { id: nextEntryId++, role: "user", content }],
  });
  void requestReply(employee);
}

// Adds entries written by the application rather than typed or generated,
// such as the outcome of a document tool run.
export function addLocalEntries(
  employee: AiEmployeeProfile,
  entries: Omit<ChatEntry, "id" | "local">[],
) {
  update(employee, {
    entries: [
      ...getSession(employee).entries,
      ...entries.map((entry) => ({ ...entry, id: nextEntryId++, local: true })),
    ],
  });
}

// Re-sends the conversation after a failure, without adding a new message.
export function retryLastMessage(employee: AiEmployeeProfile) {
  const session = getSession(employee);
  if (session.sending || !session.error) return;
  void requestReply(employee);
}
