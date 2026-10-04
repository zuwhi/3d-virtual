import "server-only";
import path from "node:path";
import { DocumentError } from "../errors";

// PDF reading with pdf.js and @napi-rs/canvas: page rasterisation and text
// layer extraction. Both ship prebuilt, so no system binaries are required.

const PDFJS_ASSETS = path.join(process.cwd(), "node_modules", "pdfjs-dist").replace(/\\/g, "/");

async function openPdf(bytes: Uint8Array, name: string) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({
    // pdf.js takes ownership of the buffer, so hand it a copy.
    data: new Uint8Array(bytes),
    standardFontDataUrl: `${PDFJS_ASSETS}/standard_fonts/`,
    cMapUrl: `${PDFJS_ASSETS}/cmaps/`,
    cMapPacked: true,
    verbosity: 0,
  });
  try {
    return { task, pdf: await task.promise };
  } catch (error) {
    const encrypted = error instanceof Error && error.name === "PasswordException";
    throw new DocumentError(
      "corrupted_file",
      encrypted
        ? `${name} is password-protected, which is not supported.`
        : `${name} could not be read as a PDF. It may be damaged.`,
      error,
    );
  }
}

export interface PdfPageContent {
  page: number;
  // Text from the PDF's own text layer; empty for scanned pages.
  text: string;
  // The page rendered to PNG, when requested.
  png?: Buffer;
}

// Reads up to `maxPages` pages. `render` controls which pages are rasterised:
// always, never, or only when the page has no usable text layer.
export async function readPdfPages(
  bytes: Uint8Array,
  name: string,
  options: { maxPages: number; scale: number; render: "always" | "never" | "if-no-text" },
): Promise<{ pageCount: number; pages: PdfPageContent[] }> {
  const { createCanvas } = await import("@napi-rs/canvas");
  const { task, pdf } = await openPdf(bytes, name);
  try {
    const pages: PdfPageContent[] = [];
    for (let number = 1; number <= Math.min(pdf.numPages, options.maxPages); number++) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""))
        .join("")
        .replace(/[ \t]+\n/g, "\n")
        .trim();

      let png: Buffer | undefined;
      if (options.render === "always" || (options.render === "if-no-text" && text.length < 20)) {
        const viewport = page.getViewport({ scale: options.scale });
        const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
        await page.render({
          canvas: canvas as unknown as HTMLCanvasElement,
          canvasContext: canvas.getContext("2d") as unknown as CanvasRenderingContext2D,
          viewport,
        }).promise;
        png = canvas.toBuffer("image/png");
      }
      pages.push({ page: number, text, png });
      page.cleanup();
    }
    return { pageCount: pdf.numPages, pages };
  } catch (error) {
    if (error instanceof DocumentError) throw error;
    throw new DocumentError("conversion_failed", `${name} could not be processed. It may be damaged.`, error);
  } finally {
    await task.destroy().catch(() => {});
  }
}
