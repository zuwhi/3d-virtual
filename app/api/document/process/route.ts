import { DocumentError, documentErrorResponse } from "@/lib/documents/errors";
import { processDocuments } from "@/lib/documents/processor";
import type { ProcessRequest, ProcessResponse } from "@/lib/documents/types";

// POST /api/document/process  { operation, fileIds, options? } -> { summary, outputs, text? }
export async function POST(request: Request) {
  try {
    let body: Partial<ProcessRequest> | null;
    try {
      body = await request.json();
    } catch {
      throw new DocumentError("invalid_request", "The request could not be read.");
    }
    const result = await processDocuments(body?.operation, body?.fileIds, {
      pages: body?.options?.pages,
    });
    return Response.json(result satisfies ProcessResponse);
  } catch (error) {
    return documentErrorResponse("api/document/process", error);
  }
}
