// Shared by the chat panel (client) and the AI service (server).

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

// Limits enforced on both sides of the API.
export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_HISTORY_MESSAGES = 30;

// Prefix of chat messages written by the application (not typed by the user)
// to tell an AI employee what its tools actually did.
export const OFFICE_NOTE_PREFIX = "[Office system note]";

export interface ChatApiRequest {
  employeeId: string;
  messages: ChatMessage[];
}

export type ChatApiResponse =
  | { message: ChatMessage }
  | { error: string; code: string };
