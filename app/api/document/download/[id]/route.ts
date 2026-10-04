import { DocumentError, documentErrorResponse } from "@/lib/documents/errors";
import { getStoredFile, readStoredFile } from "@/lib/documents/storage";
import type { FileKind } from "@/lib/documents/types";

const CONTENT_TYPES: Partial<Record<FileKind, string>> = {
  pdf: "application/pdf",
  png: "image/png",
  txt: "text/plain; charset=utf-8",
};

// GET /api/document/download/[id] -> the generated file, as an attachment.
// Only files produced by a document tool can be downloaded, looked up by
// their generated id; there is no way to name a path.
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const file = await getStoredFile(id);
    if (file.origin !== "output") {
      throw new DocumentError("file_not_found", "That file could not be found.");
    }
    const bytes = await readStoredFile(file);

    const asciiName = file.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": CONTENT_TYPES[file.kind] ?? "application/octet-stream",
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return documentErrorResponse("api/document/download", error);
  }
}
