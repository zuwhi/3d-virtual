import "server-only";
import type { ChatMessage } from "./types";

// Everything specific to OpenRouter lives in this file. The rest of the app
// only knows about createChatCompletion and AIServiceError.

const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";
const REQUEST_TIMEOUT_MS = 45_000;
const MAX_RESPONSE_TOKENS = 800;

export type AIServiceErrorCode =
  | "not_configured"
  | "timeout"
  | "network"
  | "upstream"
  | "malformed_response";

// `message` is for server logs only; it is never sent to the browser.
export class AIServiceError extends Error {
  constructor(
    public readonly code: AIServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AIServiceError";
  }
}

function getConfig() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey) {
    throw new AIServiceError(
      "not_configured",
      "OPENROUTER_API_KEY is not set. Add it to .env.local (see .env.example) and restart the server.",
    );
  }
  if (!model) {
    throw new AIServiceError(
      "not_configured",
      "OPENROUTER_MODEL is not set. Add an OpenRouter model id to .env.local (see .env.example) and restart the server.",
    );
  }
  const baseUrl = (process.env.OPENROUTER_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
  return { apiKey, model, baseUrl };
}

export async function createChatCompletion({
  system,
  messages,
}: {
  system: string;
  messages: ChatMessage[];
}): Promise<string> {
  const { apiKey, model, baseUrl } = getConfig();

  let response: Response;
  let raw: string;
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "Virtual Office",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: system }, ...messages],
        max_tokens: MAX_RESPONSE_TOKENS,
        temperature: 0.4,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
    // Read the body here too: the timeout also covers a response that
    // starts and then stalls.
    raw = await response.text();
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AIServiceError("timeout", `OpenRouter did not respond within ${REQUEST_TIMEOUT_MS} ms.`);
    }
    throw new AIServiceError("network", `Could not reach OpenRouter: ${String(error)}`);
  }

  if (!response.ok) {
    throw new AIServiceError(
      "upstream",
      `OpenRouter responded ${response.status} for model "${model}": ${raw.slice(0, 500)}`,
    );
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new AIServiceError("malformed_response", `OpenRouter returned non-JSON: ${raw.slice(0, 200)}`);
  }

  // OpenRouter can report a provider failure inside a 200 response.
  const body = data as {
    error?: { message?: unknown };
    choices?: { message?: { content?: unknown } }[];
  } | null;
  if (body?.error) {
    throw new AIServiceError("upstream", `OpenRouter error: ${String(body.error.message ?? raw.slice(0, 500))}`);
  }

  const content = body?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.trim() === "") {
    throw new AIServiceError("malformed_response", `OpenRouter response had no message content: ${raw.slice(0, 200)}`);
  }
  return content.trim();
}
