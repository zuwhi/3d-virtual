// Client for the GAMA Laravel API that keeps building names and pictures:
// home/api/virtual-company (see docs/virtual-company-api.md in GAMA).
//
// The browser talks to one origin: when NEXT_PUBLIC_GAMA_API_TOKEN is set,
// requests authenticate with a Bearer token; otherwise GAMA's session cookie
// signs the visitor in and mutations send the session's CSRF token. In
// development `next dev` forwards these paths to Laravel (LARAVEL_ORIGIN in
// next.config.ts); in production a reverse proxy serves both.

import { pictureHeight, type Picture, type PictureMount, type Quat, type Vec3 } from "./annotations";

const BASE = `${process.env.NEXT_PUBLIC_GAMA_BASE_PATH ?? ""}/home/api/virtual-company`;
const RAW_TOKEN = process.env.NEXT_PUBLIC_GAMA_API_TOKEN?.trim() ?? "";
const API_TOKEN = RAW_TOKEN.replace(/^Bearer\s+/i, "") || null;

const MESSAGES: Record<number, string> = {
  0: "Can't reach the GAMA server. Changes are not being saved.",
  401: "Sign in to GAMA to see and save names and pictures.",
  403: "Your GAMA account can't edit the Virtual Company.",
  404: "That picture is no longer on the server.",
  413: "That image is too large to upload.",
  419: "The session expired. Reload the page and try again.",
  422: "The server did not accept those details.",
  429: "Too many changes at once. Try again in a moment.",
};

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message?: string) {
    super(message ?? MESSAGES[status] ?? (status >= 500 ? "The GAMA server ran into a problem." : "The request failed."));
    this.name = "ApiError";
    this.status = status;
  }
}

let csrfToken: string | null = null;

interface Envelope<T> {
  success: boolean;
  data: T;
  message?: string;
  errors?: Record<string, string[]>;
}

async function send(path: string, init: { method?: string; json?: unknown; form?: FormData }): Promise<Response> {
  const method = init.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" };
  if (API_TOKEN) headers.Authorization = `Bearer ${API_TOKEN}`;
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET" && csrfToken) headers["X-CSRF-TOKEN"] = csrfToken;
  try {
    return await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: init.form ?? (init.json === undefined ? undefined : JSON.stringify(init.json)),
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0);
  }
}

async function request<T>(path: string, init: { method?: string; json?: unknown; form?: FormData } = {}): Promise<T> {
  let response = await send(path, init);
  // CSRF token expired: fetch a fresh one once and try again.
  if (response.status === 419 && init.method && init.method !== "GET") {
    await fetchBootstrap().catch(() => undefined);
    response = await send(path, init);
  }
  const isJson = response.headers.get("content-type")?.includes("application/json") ?? false;
  // Not GAMA answering (no proxy to Laravel, or its HTML login page).
  if (!isJson) throw new ApiError(response.status === 401 ? 401 : 0);
  const body =(isJson ? await response.json().catch(() => null) : null) as Envelope<T> | null;
  if (!response.ok || !body?.success) {
    const firstError = body?.errors ? Object.values(body.errors)[0]?.[0] : undefined;
    throw new ApiError(response.status, response.status === 422 && firstError ? `${MESSAGES[422]} ${firstError}` : undefined);
  }
  return body.data;
}

// ---------------------------------------------------------------- shapes

interface MarkerImageDto {
  id: number;
  url: string;
  aspect: number;
  description: string | null;
  sort_order: number;
}

interface MarkerDto {
  id: number;
  building_code: string | null;
  group_name: string | null;
  name: string | null;
  mount: PictureMount;
  position: Vec3;
  rotation: Quat;
  width: number;
  height: number;
  images: MarkerImageDto[];
  created_at: string | null;
}

interface BootstrapDto {
  session?: { name: string | null; csrf_token?: string | null } | null;
  buildings?: { code: string; name: string }[];
  markers?: MarkerDto[];
}

function toPicture(marker: MarkerDto): Picture | null {
  const image = marker.images[0];
  if (!image?.url) return null;
  return {
    id: String(marker.id),
    label: marker.name ?? "",
    caption: image.description ?? undefined,
    imageUrl: image.url,
    aspect: image.aspect > 0 ? image.aspect : marker.width / marker.height,
    position: marker.position.map(Number) as Vec3,
    quaternion: marker.rotation.map(Number) as Quat,
    width: Number(marker.width),
    height: Number(marker.height),
    mount: marker.mount,
    createdAt: marker.created_at ? Date.parse(marker.created_at) : 0,
  };
}

// Picture fields as the API takes them; only those present in `change`.
function toMarkerFields(change: Partial<Picture>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (change.label !== undefined) out.name = change.label;
  if (change.caption !== undefined) out.description = change.caption;
  if (change.mount !== undefined) out.mount = change.mount;
  if (change.position !== undefined) out.position = change.position;
  if (change.quaternion !== undefined) out.rotation = change.quaternion;
  if (change.width !== undefined) out.width = change.width;
  if (change.height !== undefined) out.height = change.height;
  return out;
}

// ---------------------------------------------------------------- calls

export interface Bootstrap {
  user: string | null;
  names: Record<string, string>;
  pictures: Picture[];
}

// Everything at once: the visitor's session, building names and pictures.
export async function fetchBootstrap(): Promise<Bootstrap> {
  const data = await request<BootstrapDto>("/bootstrap");
  csrfToken = data.session?.csrf_token ?? null;
  return {
    user: data.session?.name ?? null,
    names: Object.fromEntries((data.buildings ?? []).map((building) => [building.code, building.name])),
    pictures: (data.markers ?? []).map(toPicture).filter((picture): picture is Picture => picture !== null),
  };
}

// A building's own name; null goes back to the default one.
export function saveBuildingName(code: string, name: string | null): Promise<unknown> {
  return request(`/buildings/${encodeURIComponent(code)}`, { method: "PUT", json: { name } });
}

// Uploads a new picture with its image file. Resolves to the picture as the
// server keeps it.
export async function createPicture(picture: Picture, image: Blob): Promise<Picture> {
  const form = new FormData();
  const fields = toMarkerFields({ ...picture, height: pictureHeight(picture) });
  for (const [key, value] of Object.entries(fields)) {
    if (Array.isArray(value)) value.forEach((item, i) => form.append(`${key}[${i}]`, String(item)));
    else if (value !== undefined && value !== null) form.append(key, String(value));
  }
  form.append("aspect", String(picture.aspect));
  const extension = image.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
  form.append("image", image, `${picture.label || "picture"}.${extension}`);
  const marker = await request<MarkerDto>("/markers", { method: "POST", form });
  const saved = toPicture(marker);
  if (!saved) throw new ApiError(500);
  return saved;
}

export function updatePicture(id: string, change: Partial<Picture>): Promise<unknown> {
  return request(`/markers/${encodeURIComponent(id)}`, { method: "PUT", json: toMarkerFields(change) });
}

export function deletePicture(id: string): Promise<unknown> {
  return request(`/markers/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function errorMessage(reason: unknown): string {
  return reason instanceof ApiError ? reason.message : MESSAGES[0];
}
