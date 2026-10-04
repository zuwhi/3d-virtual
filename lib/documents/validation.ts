import "server-only";
import { DocumentError } from "./errors";
import { MAX_UPLOAD_BYTES, UPLOAD_EXTENSIONS, formatFileSize, type FileKind } from "./types";

function startsWith(bytes: Uint8Array, signature: number[]) {
  return signature.every((byte, index) => bytes[index] === byte);
}

function contains(bytes: Uint8Array, text: string) {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).includes(text, 0, "latin1");
}

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

// Does the content actually look like the kind its extension claims? Office
// Open XML files are zip archives, told apart by their main part's name.
const CONTENT_CHECKS: Record<Exclude<FileKind, "txt">, (bytes: Uint8Array) => boolean> = {
  pdf: (bytes) => contains(bytes.subarray(0, 1024), "%PDF-"),
  png: (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  jpg: (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  docx: (bytes) => startsWith(bytes, ZIP) && contains(bytes, "word/"),
  xlsx: (bytes) => startsWith(bytes, ZIP) && contains(bytes, "xl/"),
  pptx: (bytes) => startsWith(bytes, ZIP) && contains(bytes, "ppt/"),
  xls: (bytes) => startsWith(bytes, OLE),
  ppt: (bytes) => startsWith(bytes, OLE),
};

// Server-side gate for every upload: extension, size and content signature.
// The browser-reported MIME type is ignored because it is trivially spoofed.
export function validateUpload(name: string, bytes: Uint8Array): FileKind {
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
  const kind = UPLOAD_EXTENSIONS[extension];
  if (!kind || kind === "txt") {
    throw new DocumentError(
      "unsupported_file",
      "That file type is not supported. Please upload a PDF, Word (.docx), Excel (.xlsx, .xls), PowerPoint (.pptx, .ppt), PNG or JPG file.",
    );
  }
  if (bytes.byteLength === 0) {
    throw new DocumentError("empty_file", "That file is empty.");
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new DocumentError(
      "file_too_large",
      `That file is too large. The limit is ${formatFileSize(MAX_UPLOAD_BYTES)} per file.`,
    );
  }
  if (!CONTENT_CHECKS[kind](bytes)) {
    throw new DocumentError(
      "corrupted_file",
      `That file does not look like a valid .${extension} file. It may be damaged or have the wrong extension.`,
    );
  }
  return kind;
}
