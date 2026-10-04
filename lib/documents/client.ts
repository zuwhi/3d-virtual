import {
  MAX_UPLOAD_BYTES,
  UPLOAD_EXTENSIONS,
  formatFileSize,
  type DocumentApiError,
  type DocumentFileInfo,
  type ProcessRequest,
  type ProcessResponse,
  type ProcessResult,
  type UploadResponse,
} from "./types";

// Browser-side calls to the document API. Failures always come back as a
// friendly `error` string, never as a thrown exception.

const UNREACHABLE = "The document service could not be reached. Please check your connection and try again.";

// A quick check before uploading. The server validates again, properly.
export function checkFileBeforeUpload(file: File): string | null {
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? "";
  if (!UPLOAD_EXTENSIONS[extension]) return "This file type is not supported.";
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_UPLOAD_BYTES) return `Too large (limit ${formatFileSize(MAX_UPLOAD_BYTES)}).`;
  return null;
}

export async function uploadDocument(file: File): Promise<{ file: DocumentFileInfo } | DocumentApiError> {
  try {
    const form = new FormData();
    form.append("file", file);
    const response = await fetch("/api/document/upload", { method: "POST", body: form });
    const data = (await response.json()) as UploadResponse;
    if ("file" in data || "error" in data) return data;
  } catch {
    // Fall through to the generic message.
  }
  return { error: UNREACHABLE, code: "network" };
}

export async function runDocumentOperation(request: ProcessRequest): Promise<ProcessResult | DocumentApiError> {
  try {
    const response = await fetch("/api/document/process", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    const data = (await response.json()) as ProcessResponse;
    if ("outputs" in data || "error" in data) return data;
  } catch {
    // Fall through to the generic message.
  }
  return { error: UNREACHABLE, code: "network" };
}
