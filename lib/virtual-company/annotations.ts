// Things the visitor adds to the campus: their own names for the buildings,
// and pictures stuck onto walls or stood up as signboards. Both are kept on
// the GAMA server (see api.ts). Earlier versions kept them in the browser
// (names in localStorage, pictures in IndexedDB); the "legacy" functions
// below read that data once so it can be moved to the server.

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

// How a picture is mounted. "wall": flat against the surface it was placed
// on (a wall, or a roof or the ground when laid flat). "stand": a signboard
// on two posts, standing on the spot it was placed on.
export type PictureMount = "wall" | "stand";

export interface Picture {
  // Server id, or a temporary one ("tmp-…") while the picture is uploading.
  id: string;
  label: string;
  // Text shown on a plate under the picture; empty or missing for none.
  caption?: string;
  // Where the image is loaded from: on the server, or a blob: URL for one
  // added during this visit.
  imageUrl: string;
  // Width / height of the image.
  aspect: number;
  // Point on the surface (wall) or on the ground (stand), site coordinates.
  position: Vec3;
  // Turns the picture's +z (its front) to face out of the surface.
  quaternion: Quat;
  // Size in metres. Height is optional for pictures saved before it could
  // be set; they keep the image's own proportions (see pictureHeight).
  width: number;
  height?: number;
  mount: PictureMount;
  createdAt: number;
}

// Longest caption, in characters.
export const CAPTION_MAX = 300;

export const PICTURE_WIDTH ={ min: 0.3, max: 60, wall: 4, stand: 3 } as const;
// Limits for either side of a picture, in metres.
export const PICTURE_SIZE = { min: PICTURE_WIDTH.min, max: PICTURE_WIDTH.max } as const;

export const clampSize = (metres: number) => Math.min(PICTURE_SIZE.max, Math.max(PICTURE_SIZE.min, metres));

export function pictureHeight(picture: Pick<Picture, "width" | "height" | "aspect">): number {
  return picture.height ?? picture.width / picture.aspect;
}
// Height of the bottom of a signboard above the ground.
export const STAND_CLEARANCE = 1;

// ---------------------------------------------------------------- legacy browser storage

const NAMES_KEY = "virtual-company:building-names";

export function loadLegacyNames(): Record<string, string> {
  try {
    const stored = JSON.parse(localStorage.getItem(NAMES_KEY) ?? "{}");
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

export function clearLegacyNames(): void {
  try {
    localStorage.removeItem(NAMES_KEY);
  } catch {
    // Storage blocked: nothing to clear.
  }
}

// A picture as it was kept in IndexedDB, with its image file.
export type LegacyPicture = Omit<Picture, "imageUrl"> & { image: Blob };

const DB_NAME = "virtual-company";
const STORE = "pictures";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

const isNumbers = (value: unknown, length: number) =>
  Array.isArray(value) && value.length === length && value.every((n) => Number.isFinite(n));

// Skips records that are damaged or from an older format.
function isLegacyPicture(value: LegacyPicture): boolean {
  return (
    typeof value?.id === "string" &&
    value.image instanceof Blob &&
    Number.isFinite(value.aspect) &&
    value.aspect > 0 &&
    Number.isFinite(value.width) &&
    value.width > 0 &&
    (value.height === undefined || (Number.isFinite(value.height) && value.height > 0)) &&
    (value.caption === undefined || typeof value.caption === "string") &&
    isNumbers(value.position, 3) &&
    isNumbers(value.quaternion, 4) &&
    (value.mount === "wall" || value.mount === "stand")
  );
}

export async function loadLegacyPictures(): Promise<LegacyPicture[]> {
  if (typeof indexedDB === "undefined") return [];
  try {
    // Only open the database if it is there: opening creates it.
    const databases = await indexedDB.databases?.();
    if (databases && !databases.some((db) => db.name === DB_NAME)) return [];
    const pictures = await withStore<LegacyPicture[]>("readonly", (store) => store.getAll());
    return pictures.filter(isLegacyPicture).sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export function deleteLegacyPicture(id: string): Promise<unknown> {
  return withStore("readwrite", (store) => store.delete(id));
}

// ---------------------------------------------------------------- images

const MAX_IMAGE_SIZE = 2048;

export interface PreparedImage {
  image: Blob;
  aspect: number;
  label: string;
}

// Reads an image file, scaling it down so that its longer side is at most
// MAX_IMAGE_SIZE pixels (textures larger than that only cost memory).
export async function prepareImage(file: Blob, label = "Picture"): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  const scale = Math.min(1, MAX_IMAGE_SIZE / Math.max(width, height));
  if (scale === 1) {
    bitmap.close();
    return { image: file, aspect: width / height, label };
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const image = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not read the image"))), "image/webp", 0.9),
  );
  return { image, aspect: width / height, label };
}

export function tempId(): string {
  return `tmp-${newId()}`;
}

export const isTempId = (id: string) => id.startsWith("tmp-");

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

// True when a key press is meant for a text field, not for the controls.
export function isTyping(event: KeyboardEvent | ClipboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  if (!target) return false;
  return target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}
