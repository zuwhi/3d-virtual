export type DocumentErrorCode =
  | "invalid_request"
  | "unsupported_file"
  | "file_too_large"
  | "empty_file"
  | "corrupted_file"
  | "file_not_found"
  | "invalid_operation"
  | "invalid_pages"
  | "conversion_failed"
  | "missing_dependency"
  | "ocr_failed"
  | "no_text_found"
  | "storage_error";

const STATUS: Record<DocumentErrorCode, number> = {
  invalid_request: 400,
  unsupported_file: 415,
  file_too_large: 413,
  empty_file: 400,
  corrupted_file: 422,
  file_not_found: 404,
  invalid_operation: 400,
  invalid_pages: 400,
  conversion_failed: 500,
  missing_dependency: 503,
  ocr_failed: 500,
  no_text_found: 422,
  storage_error: 500,
};

// `userMessage` is safe to show in the browser. `detail` is for server logs
// only (raw tool output, underlying error) and is never sent to the client.
export class DocumentError extends Error {
  readonly status: number;

  constructor(
    public readonly code: DocumentErrorCode,
    public readonly userMessage: string,
    public readonly detail?: unknown,
  ) {
    super(userMessage);
    this.name = "DocumentError";
    this.status = STATUS[code];
  }
}

// Turns anything thrown by the document service into an API response.
export function documentErrorResponse(scope: string, error: unknown): Response {
  if (error instanceof DocumentError) {
    if (error.status >= 500) console.error(`[${scope}]`, error.code, error.detail ?? error.userMessage);
    return Response.json({ error: error.userMessage, code: error.code }, { status: error.status });
  }
  console.error(`[${scope}]`, error);
  return Response.json(
    { error: "Something went wrong while handling the document. Please try again.", code: "internal" },
    { status: 500 },
  );
}
