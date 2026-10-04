import "server-only";
import { PDFDocument } from "pdf-lib";
import { DocumentError } from "../errors";

// PDF assembly with pdf-lib (pure JavaScript, no external binaries).

const A4: [number, number] = [595.28, 841.89];
const PAGE_MARGIN = 24;

async function loadPdf(bytes: Uint8Array, name: string): Promise<PDFDocument> {
  try {
    const pdf = await PDFDocument.load(bytes);
    // pdf-lib parses leniently; a file with no page tree only fails here.
    pdf.getPageCount();
    return pdf;
  } catch (error) {
    const encrypted = error instanceof Error && /encrypt/i.test(error.message);
    throw new DocumentError(
      "corrupted_file",
      encrypted
        ? `${name} is password-protected, which is not supported.`
        : `${name} could not be read as a PDF. It may be damaged.`,
      error,
    );
  }
}

export async function countPdfPages(bytes: Uint8Array, name: string): Promise<number> {
  return (await loadPdf(bytes, name)).getPageCount();
}

// Parses a selection such as "1", "1-3" or "2,4" into zero-based page
// indexes, in the order given, without duplicates.
export function parsePageSelection(input: unknown, pageCount: number): number[] {
  const text = typeof input === "string" ? input.trim() : "";
  if (!text) {
    throw new DocumentError("invalid_pages", 'Please enter the pages to keep, for example "1-3" or "2,4".');
  }

  const pages: number[] = [];
  for (const part of text.split(",")) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
    if (!match) {
      throw new DocumentError(
        "invalid_pages",
        `"${part.trim()}" is not a valid page or range. Use numbers such as "1", "1-3" or "2,4".`,
      );
    }
    const first = Number(match[1]);
    const last = match[2] ? Number(match[2]) : first;
    if (first < 1 || last < first || last > pageCount) {
      throw new DocumentError(
        "invalid_pages",
        `Pages must be between 1 and ${pageCount}, and a range must go from low to high.`,
      );
    }
    for (let page = first; page <= last; page++) {
      if (!pages.includes(page - 1)) pages.push(page - 1);
    }
  }
  return pages;
}

export async function mergePdfs(files: { bytes: Uint8Array; name: string }[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const file of files) {
    const source = await loadPdf(file.bytes, file.name);
    const pages = await merged.copyPages(source, source.getPageIndices());
    pages.forEach((page) => merged.addPage(page));
  }
  return merged.save();
}

export async function extractPdfPages(
  bytes: Uint8Array,
  name: string,
  selection: unknown,
): Promise<{ bytes: Uint8Array; pages: number[] }> {
  const source = await loadPdf(bytes, name);
  const pages = parsePageSelection(selection, source.getPageCount());
  const result = await PDFDocument.create();
  const copied = await result.copyPages(source, pages);
  copied.forEach((page) => result.addPage(page));
  return { bytes: await result.save(), pages };
}

// One A4 page per image, portrait or landscape to suit it, scaled to fit.
export async function imagesToPdf(
  images: { bytes: Uint8Array; name: string; kind: "png" | "jpg" }[],
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (const image of images) {
    let embedded;
    try {
      embedded = image.kind === "png" ? await pdf.embedPng(image.bytes) : await pdf.embedJpg(image.bytes);
    } catch (error) {
      throw new DocumentError("corrupted_file", `${image.name} could not be read as an image. It may be damaged.`, error);
    }
    const landscape = embedded.width > embedded.height;
    const [pageWidth, pageHeight] = landscape ? [A4[1], A4[0]] : A4;
    const scale = Math.min(
      (pageWidth - PAGE_MARGIN * 2) / embedded.width,
      (pageHeight - PAGE_MARGIN * 2) / embedded.height,
      1,
    );
    const width = embedded.width * scale;
    const height = embedded.height * scale;
    pdf
      .addPage([pageWidth, pageHeight])
      .drawImage(embedded, { x: (pageWidth - width) / 2, y: (pageHeight - height) / 2, width, height });
  }
  return pdf.save();
}
