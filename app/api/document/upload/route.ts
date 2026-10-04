import { DocumentError, documentErrorResponse } from "@/lib/documents/errors";
import { cleanupExpired, saveFile, toFileInfo } from "@/lib/documents/storage";
import { MAX_UPLOAD_BYTES, formatFileSize, type UploadResponse } from "@/lib/documents/types";
import { validateUpload } from "@/lib/documents/validation";

// POST /api/document/upload  (multipart form, field "file") -> { file }
export async function POST(request: Request) {
  try {
    const tooLarge = new DocumentError(
      "file_too_large",
      `That file is too large. The limit is ${formatFileSize(MAX_UPLOAD_BYTES)} per file.`,
    );
    // Reject obviously oversized bodies before reading them.
    if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 64 * 1024) throw tooLarge;

    let file: FormDataEntryValue | null;
    try {
      file = (await request.formData()).get("file");
    } catch {
      throw new DocumentError("invalid_request", "The upload could not be read. Please try again.");
    }
    if (!(file instanceof File)) {
      throw new DocumentError("invalid_request", "No file was received.");
    }
    if (file.size > MAX_UPLOAD_BYTES) throw tooLarge;

    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = validateUpload(file.name, bytes);
    const stored = await saveFile("upload", file.name, kind, bytes);
    void cleanupExpired();

    return Response.json({ file: toFileInfo(stored) } satisfies UploadResponse);
  } catch (error) {
    return documentErrorResponse("api/document/upload", error);
  }
}
