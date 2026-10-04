import {
  MAX_FILES_PER_OPERATION,
  type DocumentFileInfo,
  type FileKind,
} from "./types";

// The catalogue of document tools. The UI offers an operation when the
// attached files match it, and the server checks the same rules before
// running it. Adding a tool means adding an entry here and a handler in
// processor.ts.

export type OperationId =
  | "word-to-pdf"
  | "excel-to-pdf"
  | "powerpoint-to-pdf"
  | "image-to-pdf"
  | "pdf-to-image"
  | "merge-pdf"
  | "split-pdf"
  | "ocr";

export interface DocumentOperation {
  id: OperationId;
  label: string;
  // Every attached file must be one of these kinds.
  accepts: FileKind[];
  minFiles: number;
  maxFiles: number;
  // The operation needs a page selection such as "1-3,5".
  needsPages?: boolean;
}

export const DOCUMENT_OPERATIONS: DocumentOperation[] = [
  { id: "word-to-pdf", label: "Word → PDF", accepts: ["docx"], minFiles: 1, maxFiles: 1 },
  { id: "excel-to-pdf", label: "Excel → PDF", accepts: ["xlsx", "xls"], minFiles: 1, maxFiles: 1 },
  { id: "powerpoint-to-pdf", label: "PowerPoint → PDF", accepts: ["pptx", "ppt"], minFiles: 1, maxFiles: 1 },
  { id: "image-to-pdf", label: "Image → PDF", accepts: ["png", "jpg"], minFiles: 1, maxFiles: MAX_FILES_PER_OPERATION },
  { id: "pdf-to-image", label: "PDF → Images", accepts: ["pdf"], minFiles: 1, maxFiles: 1 },
  { id: "merge-pdf", label: "Merge PDFs", accepts: ["pdf"], minFiles: 2, maxFiles: MAX_FILES_PER_OPERATION },
  { id: "split-pdf", label: "Split PDF", accepts: ["pdf"], minFiles: 1, maxFiles: 1, needsPages: true },
  { id: "ocr", label: "Extract text (OCR)", accepts: ["pdf", "png", "jpg"], minFiles: 1, maxFiles: 1 },
];

export function getOperation(id: string): DocumentOperation | undefined {
  return DOCUMENT_OPERATIONS.find((operation) => operation.id === id);
}

export function operationAccepts(
  operation: DocumentOperation,
  files: Pick<DocumentFileInfo, "kind">[],
): boolean {
  return (
    files.length >= operation.minFiles &&
    files.length <= operation.maxFiles &&
    files.every((file) => operation.accepts.includes(file.kind))
  );
}

export function operationsFor(files: Pick<DocumentFileInfo, "kind">[]): DocumentOperation[] {
  return DOCUMENT_OPERATIONS.filter((operation) => operationAccepts(operation, files));
}
