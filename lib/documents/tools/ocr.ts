import "server-only";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { DocumentError } from "../errors";
import { CACHE_DIR } from "../storage";

// OCR with tesseract.js (Tesseract compiled to WebAssembly), so no system
// Tesseract install is needed. Language data is downloaded once, on first
// use, and cached in the storage directory.

const LANGUAGES = ["eng", "ind"];

export async function recognizeImages(images: Uint8Array[]): Promise<string[]> {
  if (images.length === 0) return [];

  let worker;
  try {
    const cachePath = path.join(CACHE_DIR, "tessdata");
    await mkdir(cachePath, { recursive: true });
    const { createWorker } = await import("tesseract.js");
    worker = await createWorker(LANGUAGES, 1, { cachePath });
  } catch (error) {
    throw new DocumentError(
      "ocr_failed",
      "The text recognition engine could not start. It needs an internet connection the first time it runs, to download its language data.",
      error,
    );
  }

  try {
    const texts: string[] = [];
    for (const image of images) {
      const { data } = await worker.recognize(Buffer.from(image));
      texts.push(data.text.trim());
    }
    return texts;
  } catch (error) {
    throw new DocumentError("ocr_failed", "The text in this file could not be recognised.", error);
  } finally {
    await worker.terminate().catch(() => {});
  }
}
