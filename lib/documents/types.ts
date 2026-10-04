// Shared by the document UI (client) and the document service (server).

export type FileKind =
  | "pdf"
  | "docx"
  | "xlsx"
  | "xls"
  | "pptx"
  | "ppt"
  | "png"
  | "jpg"
  | "txt";

// What the browser is allowed to know about a stored file. Never a path.
export interface DocumentFileInfo {
  id: string;
  name: string;
  size: number;
  kind: FileKind;
}

// Accepted upload extensions and the kind each one maps to.
export const UPLOAD_EXTENSIONS: Record<string, FileKind> = {
  pdf: "pdf",
  docx: "docx",
  xlsx: "xlsx",
  xls: "xls",
  pptx: "pptx",
  ppt: "ppt",
  png: "png",
  jpg: "jpg",
  jpeg: "jpg",
};

export const UPLOAD_ACCEPT = Object.keys(UPLOAD_EXTENSIONS)
  .map((extension) => `.${extension}`)
  .join(",");

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const MAX_FILES_PER_OPERATION = 10;
// Page caps keep a single request from running for minutes.
export const MAX_PDF_IMAGE_PAGES = 20;
export const MAX_OCR_PAGES = 10;

export type DocumentApiError = { error: string; code: string };

export type UploadResponse = { file: DocumentFileInfo } | DocumentApiError;

export interface ProcessRequest {
  operation: string;
  fileIds: string[];
  options?: { pages?: string };
}

export interface ProcessResult {
  // One sentence describing what was produced, written by the application.
  summary: string;
  outputs: DocumentFileInfo[];
  // Extracted text, for OCR.
  text?: string;
}

export type ProcessResponse = ProcessResult | DocumentApiError;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
