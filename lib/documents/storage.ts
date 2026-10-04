import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { DocumentError } from "./errors";
import type { DocumentFileInfo, FileKind } from "./types";

// Temporary storage for uploads and generated files.
//
// Files are stored as <uuid>.bin next to a <uuid>.json record. Nothing on
// disk uses a name or extension chosen by the user, and every lookup goes
// through a strict id check, so a request can only ever reach files this
// module created.

const ROOT = path.resolve(
  /* turbopackIgnore: true */
  process.env.DOCUMENT_STORAGE_DIR || path.join(process.cwd(), "storage", "documents"),
);
const FILES_DIR = path.join(ROOT, "files");
const WORK_DIR = path.join(ROOT, "work");
export const CACHE_DIR = path.join(ROOT, "cache");

const FILE_TTL_MS = 60 * 60 * 1000;
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type FileOrigin = "upload" | "output";

export interface StoredFile extends DocumentFileInfo {
  origin: FileOrigin;
  createdAt: number;
}

export function toFileInfo({ id, name, size, kind }: StoredFile): DocumentFileInfo {
  return { id, name, size, kind };
}

// Reduces a user-supplied name to something safe to show and to use in a
// Content-Disposition header. It is never used as a path on disk.
export function safeFileName(name: string): string {
  const base = name.replace(/^.*[\\/]/, "");
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*\\/]/g, "_")
    .replace(/^\.+/, "")
    .trim();
  return (cleaned || "file").slice(0, 120);
}

function dataPath(id: string) {
  return path.join(FILES_DIR, `${id}.bin`);
}

function recordPath(id: string) {
  return path.join(FILES_DIR, `${id}.json`);
}

async function ensureDir(dir: string) {
  try {
    await mkdir(dir, { recursive: true });
  } catch (error) {
    throw new DocumentError("storage_error", "The server could not prepare its document storage.", error);
  }
}

export async function saveFile(
  origin: FileOrigin,
  name: string,
  kind: FileKind,
  bytes: Uint8Array,
): Promise<StoredFile> {
  await ensureDir(FILES_DIR);
  const record: StoredFile = {
    id: randomUUID(),
    name: safeFileName(name),
    size: bytes.byteLength,
    kind,
    origin,
    createdAt: Date.now(),
  };
  try {
    await writeFile(dataPath(record.id), bytes);
    await writeFile(recordPath(record.id), JSON.stringify(record));
  } catch (error) {
    throw new DocumentError("storage_error", "The server could not save the file. Please try again.", error);
  }
  return record;
}

export async function getStoredFile(id: unknown): Promise<StoredFile> {
  if (typeof id !== "string" || !ID_PATTERN.test(id)) {
    throw new DocumentError("file_not_found", "That file could not be found.");
  }
  try {
    const record = JSON.parse(await readFile(recordPath(id), "utf8")) as StoredFile;
    if (Date.now() - record.createdAt > FILE_TTL_MS) throw new Error("expired");
    return record;
  } catch {
    throw new DocumentError(
      "file_not_found",
      "That file is no longer available. Files are kept for one hour; please upload it again.",
    );
  }
}

export async function readStoredFile(file: StoredFile): Promise<Buffer> {
  try {
    return await readFile(dataPath(file.id));
  } catch (error) {
    throw new DocumentError("file_not_found", "That file is no longer available. Please upload it again.", error);
  }
}

// A private scratch directory for tools that work on real files (office
// converters). The caller removes it when done.
export async function createWorkDir(): Promise<string> {
  await ensureDir(WORK_DIR);
  try {
    return await mkdtemp(path.join(WORK_DIR, "job-"));
  } catch (error) {
    throw new DocumentError("storage_error", "The server could not prepare its document storage.", error);
  }
}

export async function removeWorkDir(dir: string) {
  await rm(dir, { recursive: true, force: true }).catch(() => {});
}

// Deletes stored files and abandoned work directories older than the TTL.
// Called opportunistically on uploads; failures are ignored.
export async function cleanupExpired() {
  const cutoff = Date.now() - FILE_TTL_MS;
  for (const dir of [FILES_DIR, WORK_DIR]) {
    const names = await readdir(/* turbopackIgnore: true */ dir).catch(() => [] as string[]);
    await Promise.all(
      names.map(async (name) => {
        const target = path.join(dir, name);
        const info = await stat(target).catch(() => null);
        if (info && info.mtimeMs < cutoff) await rm(target, { recursive: true, force: true }).catch(() => {});
      }),
    );
  }
}
