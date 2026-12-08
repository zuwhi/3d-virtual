// Things the visitor adds to the campus: their own names for the buildings,
// and pictures stuck onto walls or stood up as signboards. Both are kept in
// the browser, so they survive a reload: names in localStorage, pictures
// (with their image files) in IndexedDB.

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

// How a picture is mounted. "wall": flat against the surface it was placed
// on (a wall, or a roof or the ground when laid flat). "stand": a signboard
// on two posts, standing on the spot it was placed on.
export type PictureMount = "wall" | "stand";

export interface Picture {
  id: string;
  label: string;
  image: Blob;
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

export const PICTURE_WIDTH = { min: 0.3, max: 60, wall: 4, stand: 3 } as const;
// Limits for either side of a picture, in metres.
export const PICTURE_SIZE = { min: PICTURE_WIDTH.min, max: PICTURE_WIDTH.max } as const;

export const clampSize = (metres: number) => Math.min(PICTURE_SIZE.max, Math.max(PICTURE_SIZE.min, metres));

export function pictureHeight(picture: Pick<Picture, "width" | "height" | "aspect">): number {
  return picture.height ?? picture.width / picture.aspect;
}
// Height of the bottom of a signboard above the ground.
export const STAND_CLEARANCE = 1;

// ---------------------------------------------------------------- names

const NAMES_KEY = "virtual-company:building-names";

export function loadBuildingNames(): Record<string, string> {
  try {
    const stored = JSON.parse(localStorage.getItem(NAMES_KEY) ?? "{}");
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

export function saveBuildingNames(names: Record<string, string>): void {
  try {
    localStorage.setItem(NAMES_KEY, JSON.stringify(names));
  } catch {
    // Storage full or blocked: the names still apply until the page closes.
  }
}

// ---------------------------------------------------------------- pictures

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
function isPicture(value: Picture): boolean {
  return (
    typeof value?.id === "string" &&
    value.image instanceof Blob &&
    Number.isFinite(value.aspect) &&
    value.aspect > 0 &&
    Number.isFinite(value.width) &&
    value.width > 0 &&
    (value.height === undefined || (Number.isFinite(value.height) && value.height > 0)) &&
    isNumbers(value.position, 3) &&
    isNumbers(value.quaternion, 4) &&
    (value.mount === "wall" || value.mount === "stand")
  );
}

export async function loadPictures(): Promise<Picture[]> {
  try {
    const pictures = await withStore<Picture[]>("readonly", (store) => store.getAll());
    return pictures.filter(isPicture).sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export function savePicture(picture: Picture): Promise<unknown> {
  return withStore("readwrite", (store) => store.put(picture));
}

export function deletePicture(id: string): Promise<unknown> {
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
