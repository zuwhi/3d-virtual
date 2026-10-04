import "server-only";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { DocumentError } from "./errors";
import { getOperation, operationAccepts, type OperationId } from "./operations";
import {
  createWorkDir,
  getStoredFile,
  readStoredFile,
  removeWorkDir,
  saveFile,
  toFileInfo,
  type StoredFile,
} from "./storage";
import { convertOfficeToPdf, type OfficeApp } from "./tools/office";
import { recognizeImages } from "./tools/ocr";
import { extractPdfPages, imagesToPdf, mergePdfs } from "./tools/pdf";
import { readPdfPages } from "./tools/pdfRender";
import {
  MAX_OCR_PAGES,
  MAX_PDF_IMAGE_PAGES,
  type FileKind,
  type ProcessResult,
} from "./types";

interface ToolInput {
  file: StoredFile;
  bytes: Buffer;
}

interface ToolOutput {
  summary: string;
  files: { name: string; kind: FileKind; bytes: Uint8Array }[];
  text?: string;
}

type ToolHandler = (inputs: ToolInput[], options: { pages?: unknown }) => Promise<ToolOutput>;

function baseName(name: string) {
  return name.replace(/\.[^.]+$/, "");
}

function officeToPdf(app: OfficeApp): ToolHandler {
  return async ([{ file, bytes }]) => {
    const workDir = await createWorkDir();
    try {
      // The converter needs a real file with the right extension; the name
      // is fixed, so nothing user-supplied reaches the filesystem.
      const inputPath = path.join(workDir, `input.${file.kind}`);
      await writeFile(inputPath, bytes);
      const pdf = await convertOfficeToPdf(app, inputPath, workDir);
      const name = `${baseName(file.name)}.pdf`;
      return { summary: `Done. ${name} is ready.`, files: [{ name, kind: "pdf", bytes: pdf }] };
    } finally {
      await removeWorkDir(workDir);
    }
  };
}

const HANDLERS: Record<OperationId, ToolHandler> = {
  "word-to-pdf": officeToPdf("word"),
  "excel-to-pdf": officeToPdf("excel"),
  "powerpoint-to-pdf": officeToPdf("powerpoint"),

  "image-to-pdf": async (inputs) => {
    const pdf = await imagesToPdf(
      inputs.map(({ file, bytes }) => ({ bytes, name: file.name, kind: file.kind as "png" | "jpg" })),
    );
    const name = inputs.length === 1 ? `${baseName(inputs[0].file.name)}.pdf` : "images.pdf";
    const pages = inputs.length === 1 ? "" : ` It has ${inputs.length} pages, one per image.`;
    return { summary: `Done. ${name} is ready.${pages}`, files: [{ name, kind: "pdf", bytes: pdf }] };
  },

  "pdf-to-image": async ([{ file, bytes }]) => {
    const { pageCount, pages } = await readPdfPages(bytes, file.name, {
      maxPages: MAX_PDF_IMAGE_PAGES,
      scale: 2,
      render: "always",
    });
    const files = pages.map(({ page, png }) => ({
      name: `${baseName(file.name)}-page-${page}.png`,
      kind: "png" as const,
      bytes: png!,
    }));
    const capped =
      pageCount > pages.length ? ` The PDF has ${pageCount} pages; only the first ${pages.length} were converted.` : "";
    return {
      summary: `Done. ${files.length} page image${files.length === 1 ? " is" : "s are"} ready.${capped}`,
      files,
    };
  },

  "merge-pdf": async (inputs) => {
    const pdf = await mergePdfs(inputs.map(({ file, bytes }) => ({ bytes, name: file.name })));
    return {
      summary: `Done. merged.pdf is ready, combining ${inputs.length} files in the order you attached them.`,
      files: [{ name: "merged.pdf", kind: "pdf", bytes: pdf }],
    };
  },

  "split-pdf": async ([{ file, bytes }], options) => {
    const { bytes: pdf, pages } = await extractPdfPages(bytes, file.name, options.pages);
    const name = `${baseName(file.name)}-pages.pdf`;
    const list = pages.map((page) => page + 1).join(", ");
    return {
      summary: `Done. ${name} is ready, containing page${pages.length === 1 ? "" : "s"} ${list} of ${file.name}.`,
      files: [{ name, kind: "pdf", bytes: pdf }],
    };
  },

  ocr: async ([{ file, bytes }]) => {
    let texts: string[];
    let capped = "";
    if (file.kind === "pdf") {
      // Use the PDF's own text where it has any; only scanned pages are
      // rendered and sent through OCR.
      const { pageCount, pages } = await readPdfPages(bytes, file.name, {
        maxPages: MAX_OCR_PAGES,
        scale: 2,
        render: "if-no-text",
      });
      const scanned = pages.filter((page) => page.png);
      const recognised = await recognizeImages(scanned.map((page) => page.png!));
      texts = pages.map((page) => (page.png ? recognised[scanned.indexOf(page)] : page.text));
      if (pageCount > pages.length) {
        capped = ` The PDF has ${pageCount} pages; only the first ${pages.length} were read.`;
      }
    } else {
      texts = await recognizeImages([bytes]);
    }

    const text = texts
      .map((pageText, index) => (texts.length > 1 ? `--- Page ${index + 1} ---\n${pageText}` : pageText))
      .join("\n\n")
      .trim();
    if (!text) {
      throw new DocumentError("no_text_found", `No readable text was found in ${file.name}.`);
    }
    const name = `${baseName(file.name)}-text.txt`;
    return {
      summary: `Done. I extracted the text from ${file.name} (${text.length.toLocaleString("en-US")} characters).${capped}`,
      files: [{ name, kind: "txt", bytes: Buffer.from(text, "utf8") }],
      text,
    };
  },
};

// Runs one document tool on previously uploaded files and stores what it
// produces. This is the only way a tool runs: an explicit request naming the
// operation and the files. Nothing here is reachable from the LLM.
export async function processDocuments(
  operationId: unknown,
  fileIds: unknown,
  options: { pages?: unknown } = {},
): Promise<ProcessResult> {
  const operation = typeof operationId === "string" ? getOperation(operationId) : undefined;
  if (!operation) {
    throw new DocumentError("invalid_operation", "That document operation is not available.");
  }
  if (!Array.isArray(fileIds) || fileIds.length === 0) {
    throw new DocumentError("invalid_request", "Please attach a file first.");
  }

  const files = await Promise.all(fileIds.map((id) => getStoredFile(id)));
  if (files.some((file) => file.origin !== "upload") || !operationAccepts(operation, files)) {
    throw new DocumentError("invalid_operation", `"${operation.label}" cannot be used with the attached files.`);
  }

  const inputs = await Promise.all(files.map(async (file) => ({ file, bytes: await readStoredFile(file) })));

  let output: ToolOutput;
  try {
    output = await HANDLERS[operation.id](inputs, options);
  } catch (error) {
    if (error instanceof DocumentError) throw error;
    throw new DocumentError("conversion_failed", `"${operation.label}" failed. The file may be damaged.`, error);
  }

  const outputs = [];
  for (const file of output.files) {
    outputs.push(toFileInfo(await saveFile("output", file.name, file.kind, file.bytes)));
  }
  return { summary: output.summary, outputs, text: output.text };
}
