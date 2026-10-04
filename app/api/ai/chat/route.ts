import {
  AIRequestError,
  findEmployee,
  generateEmployeeReply,
} from "@/lib/ai/employeeAI";
import { AIServiceError } from "@/lib/ai/openrouter";
import { MAX_MESSAGE_LENGTH, type ChatApiResponse } from "@/lib/ai/types";

function reply(body: ChatApiResponse, status = 200) {
  return Response.json(body, { status });
}

// POST /api/ai/chat  { employeeId, messages } -> { message } | { error, code }
// Details of any failure are logged here; the browser only gets a friendly line.
export async function POST(request: Request) {
  let body: { employeeId?: unknown; messages?: unknown } | null;
  try {
    body = await request.json();
  } catch {
    return reply({ error: "The request could not be read.", code: "invalid_request" }, 400);
  }

  let name = "This employee";
  try {
    const employee = findEmployee(body?.employeeId);
    name = employee.name;
    const content = await generateEmployeeReply(employee, body?.messages);
    return reply({ message: { role: "assistant", content } });
  } catch (error) {
    if (error instanceof AIRequestError) {
      const message =
        error.code === "invalid_employee"
          ? "That employee is not available for chat."
          : `Please send ${name} a message of up to ${MAX_MESSAGE_LENGTH} characters.`;
      return reply({ error: message, code: error.code }, 400);
    }

    console.error("[api/ai/chat]", error);
    const unavailable = `Sorry, ${name} is currently unavailable. Please try again.`;
    if (error instanceof AIServiceError) {
      switch (error.code) {
        case "not_configured":
          return reply(
            {
              error: `Sorry, ${name} is currently unavailable. The AI service has not been set up on the server.`,
              code: error.code,
            },
            503,
          );
        case "timeout":
          return reply(
            { error: `${name} is taking too long to respond. Please try again.`, code: error.code },
            504,
          );
        default:
          return reply({ error: unavailable, code: error.code }, 502);
      }
    }
    return reply({ error: unavailable, code: "internal" }, 500);
  }
}
