import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import {
  CanvasTexture,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  type Camera,
  type Group,
  type Intersection,
  type Object3D,
  type Texture,
} from "three";
import { STAND_CLEARANCE, isTyping, pictureHeight, type Picture, type PictureMount, type Quat, type Vec3 } from "@/lib/virtual-company/annotations";
import type { Placement, PlacementSpot } from "./useAnnotations";
import { markShadowsDirty } from "./renderState";

// Pictures sit this far off the surface, so they don't flicker into it.
const WALL_GAP = 0.05;
// Surfaces facing up more than this count as floors and roofs.
const FLOOR_NORMAL_Y = 0.7;
// A click moves the pointer less than this many pixels; more is a drag.
const CLICK_SLOP = 6;

const UP = new Vector3(0, 1, 0);
const normal = new Vector3();
const axisX = new Vector3();
const axisY = new Vector3();
const basis = new Matrix4();
const pointer = new Vector2();
const turn = new Quaternion();

// Loads an image (server or blob: URL) as a texture.
function useImageTexture(url: string): Texture | null {
  const [texture, setTexture] = useState<Texture | null>(null);
  useEffect(() => {
    let loaded: Texture | null = null;
    let cancelled = false;
    new TextureLoader().load(url, (result) => {
      if (cancelled) {
        result.dispose();
        return;
      }
      result.colorSpace = SRGBColorSpace;
      result.anisotropy = 8;
      loaded = result;
      setTexture(result);
    });
    return () => {
      cancelled = true;
      loaded?.dispose();
      setTexture(null);
    };
  }, [url]);
  return texture;
}

// Where and how a picture would go for a ray hitting the scene: flat
// against walls, and on floors and roofs either standing up as a signboard
// turned to the camera or laid flat with its top away from the viewer.
function spotFromHit(hit: Intersection, rayDirection: Vector3, camera: Camera, layFlat: boolean): PlacementSpot | null {
  if (!hit.face) return null;
  normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
  // Faces drawn from both sides: use the side the viewer is on.
  if (normal.dot(rayDirection) > 0) normal.negate();

  const point = hit.point;
  if (normal.y > FLOOR_NORMAL_Y && !layFlat) {
    const yaw = Math.atan2(camera.position.x - point.x, camera.position.z - point.z);
    turn.setFromAxisAngle(UP, yaw);
    return { position: [point.x, point.y, point.z], quaternion: turn.toArray() as Quat, mount: "stand" };
  }

  // Picture's up: world up on walls; on floors, away from the viewer.
  if (Math.abs(normal.y) > FLOOR_NORMAL_Y) {
    axisY.set(point.x - camera.position.x, 0, point.z - camera.position.z);
    if (axisY.lengthSq() < 1e-6) axisY.set(0, 0, -1);
    axisY.normalize();
  } else {
    axisY.copy(UP);
  }
  axisX.crossVectors(axisY, normal).normalize();
  axisY.crossVectors(normal, axisX);
  basis.makeBasis(axisX, axisY, normal);
  turn.setFromRotationMatrix(basis);
  const position: Vec3 = [
    point.x + normal.x * WALL_GAP,
    point.y + normal.y * WALL_GAP,
    point.z + normal.z * WALL_GAP,
  ];
  return { position, quaternion: turn.toArray() as Quat, mount: "wall" };
}

// Hidden things (the campus while inside a building) can't be hit.
function isShown(object: Object3D): boolean {
  for (let current: Object3D | null = object; current; current = current.parent) if (!current.visible) return false;
  return true;
}

// One picture: a print on a wall, or a signboard on two posts. No border:
// a selected picture (or one being placed) is tinted blue instead.
// Caption plate: dark text on a white plate as wide as the picture, with
// as many lines as the text needs (up to CAPTION_LINES).
const CAPTION_LINES = 6;
const CAPTION_PX = 1024;

function layoutCaption(text: string, width: number) {
  // Line height in metres: readable from a few metres off, in step with the
  // picture's size.
  const line = Math.min(1.2, Math.max(0.11, width * 0.075));
  const scale = CAPTION_PX / width;
  const font = Math.round(line * 0.66 * scale);
  const pad = line * 0.45;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return null;
  const fontSpec = `700 ${font}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  context.font = fontSpec;
  const room = CAPTION_PX - pad * 2 * scale;

  // Word wrap, breaking words too long for a line.
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let current = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      let piece = word;
      while (context.measureText(piece).width > room) {
        let cut = piece.length - 1;
        while (cut > 1 && context.measureText(piece.slice(0, cut)).width > room) cut--;
        if (current) lines.push(current);
        lines.push(piece.slice(0, cut));
        current = "";
        piece = piece.slice(cut);
      }
      const next = current ? `${current} ${piece}` : piece;
      if (context.measureText(next).width > room && current) {
        lines.push(current);
        current = piece;
      } else current = next;
    }
    lines.push(current);
  }
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  if (!lines.length) return null;
  if (lines.length > CAPTION_LINES) {
    lines.length = CAPTION_LINES;
    lines[CAPTION_LINES - 1] = `${lines[CAPTION_LINES - 1].replace(/.{0,2}$/, "")}…`;
  }

  const plateHeight = lines.length * line + pad * 2;
  canvas.width = CAPTION_PX;
  canvas.height = Math.max(8, Math.round(plateHeight * scale));
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#1e293b";
  context.font = fontSpec;
  context.textBaseline = "middle";
  context.textAlign = "center";
  lines.forEach((text, i) => context.fillText(text, CAPTION_PX / 2, (pad + (i + 0.5) * line) * scale));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, height: plateHeight };
}

// The plate hangs under the picture, its top edge `gap` below the picture.
function CaptionPlate({ text, width, top, ghost, onPointerDown }: { text: string; width: number; top: number; ghost: boolean; onPointerDown?: (event: ThreeEvent<PointerEvent>) => void }) {
  const plate = useMemo(() => layoutCaption(text, width), [text, width]);
  useEffect(() => () => plate?.texture.dispose(), [plate]);
  if (!plate) return null;
  const gap = Math.min(0.3, width * 0.03);
  return (
    <mesh position={[0, top - gap - plate.height / 2, 0]} onPointerDown={onPointerDown} renderOrder={1}>
      <planeGeometry args={[width, plate.height]} />
      <meshStandardMaterial map={plate.texture} emissiveMap={plate.texture} emissive="#ffffff" emissiveIntensity={0.35} roughness={0.8} transparent={ghost} opacity={ghost ? 0.7 : 1} polygonOffset polygonOffsetFactor={-4} />
    </mesh>
  );
}

function PictureModel({
  texture,
  width,
  height,
  mount,
  caption,
  selected = false,
  ghost = false,
  onPointerDown,
}: {
  texture: Texture | null;
  width: number;
  height: number;
  mount: PictureMount;
  caption?: string;
  selected?: boolean;
  ghost?: boolean;
  onPointerDown?: (event: ThreeEvent<PointerEvent>) => void;
}) {
  const opacity = ghost ? 0.7 : 1;
  const plate = caption?.trim() ? (
    <CaptionPlate text={caption.trim()} width={width} top={-height / 2} ghost={ghost} onPointerDown={onPointerDown} />
  ) : null;
  const image = (
    <mesh onPointerDown={onPointerDown} renderOrder={1}>
      <planeGeometry args={[width, height]} />
      {/* A new material once the image has loaded: three.js only builds the
          shader for an image map if the map is there when it first draws. */}
      <meshStandardMaterial
        key={texture?.uuid ?? "loading"}
        map={texture}
        color={texture ? "#ffffff" : ghost ? "#93c5fd" : "#cbd5e1"}
        emissive={selected || ghost ? "#3b82f6" : "#000000"}
        emissiveIntensity={selected || ghost ? 0.25 : 0}
        roughness={0.75}
        transparent={ghost}
        opacity={opacity}
        polygonOffset
        polygonOffsetFactor={-4}
        depthWrite={!ghost}
      />
    </mesh>
  );

  if (mount === "stand") {
    const centre = STAND_CLEARANCE + height / 2;
    const postHeight = STAND_CLEARANCE + height * 0.8;
    const postX = Math.max(0.2, width * 0.36);
    const post = Math.max(0.08, Math.min(0.2, width * 0.03));
    return (
      <group>
        <group position={[0, centre, 0]}>
          <mesh castShadow={!ghost} onPointerDown={onPointerDown}>
            <boxGeometry args={[width, height, 0.08]} />
            <meshStandardMaterial color="#334155" roughness={0.6} transparent={ghost} opacity={opacity} />
          </mesh>
          <group position={[0, 0, 0.042]}>
            {image}
            {plate}
          </group>
        </group>
        {[-postX, postX].map((x) => (
          <mesh key={x} position={[x, postHeight / 2, -0.04 - post / 2]} castShadow={!ghost}>
            <boxGeometry args={[post, postHeight, post]} />
            <meshStandardMaterial color="#64748b" metalness={0.4} roughness={0.5} transparent={ghost} opacity={opacity} />
          </mesh>
        ))}
      </group>
    );
  }

  return plate ? (
    <group>
      {image}
      {plate}
    </group>
  ) : (
    image
  );
}

function PlacedPicture({
  picture,
  spot,
  selected,
  onGrab,
}: {
  picture: Picture;
  // Where it is being dragged to, if it is.
  spot?: PlacementSpot | null;
  selected: boolean;
  onGrab?: (picture: Picture, event: ThreeEvent<PointerEvent>) => void;
}) {
  const texture = useImageTexture(picture.imageUrl);
  const at = spot ?? picture;
  // Signboards cast shadows: redraw the shadow map when one moves or goes.
  const invalidate = useThree((state) => state.invalidate);
  const castsShadow = at.mount === "stand";
  useEffect(() => {
    if (!castsShadow) return;
    markShadowsDirty();
    invalidate();
    return () => markShadowsDirty();
  }, [castsShadow, at.position, at.quaternion, picture.width, picture.height, invalidate]);
  return (
    <group position={at.position} quaternion={at.quaternion}>
      <PictureModel
        texture={texture}
        width={picture.width}
        height={pictureHeight(picture)}
        mount={at.mount}
        caption={picture.caption}
        selected={selected}
        onPointerDown={onGrab && ((event) => onGrab(picture, event))}
      />
    </group>
  );
}

// A picture that is not on the site yet, at a spot: the one being placed,
// or an empty frame where a dragged file would land.
function GhostPicture({ image, width, height, spot }: { image?: string; width: number; height: number; spot: PlacementSpot }) {
  return (
    <group position={spot.position} quaternion={spot.quaternion}>
      {image ? <GhostWithImage image={image} width={width} height={height} mount={spot.mount} /> : <PictureModel texture={null} width={width} height={height} mount={spot.mount} ghost />}
    </group>
  );
}

function GhostWithImage({ image, width, height, mount }: { image: string; width: number; height: number; mount: PictureMount }) {
  const texture = useImageTexture(image);
  return <PictureModel texture={texture} width={width} height={height} mount={mount} ghost />;
}

function setCursor(element: HTMLElement, cursor: string) {
  element.style.cursor = cursor;
}

// Marks a drag from the editor's picture list (moving a placed picture).
export const PICTURE_DRAG_TYPE = "application/x-virtual-company-picture";

const firstImageFile = (data: DataTransfer | null) => Array.from(data?.files ?? []).find((file) => file.type.startsWith("image/")) ?? null;

// Pictures the visitor has put up, and the ways of putting them up. The
// scene passed as children is the surface pictures go onto.
//
// - Placing (a picture chosen in the editor): it follows the pointer over
//   the scene, a click puts it there; the wheel or [ and ] resize it.
// - Dropping an image file onto the view puts it where it is dropped.
// - In edit mode, a placed picture can be dragged to another spot, or
//   dragged from the editor's list onto the view.
export default function WallPictures({
  pictures,
  selectedId,
  placement,
  layFlat,
  editable,
  dropWidth,
  lookBlockedRef,
  onSelect,
  onPlace,
  onResize,
  onMove,
  onDropFile,
  children,
}: {
  pictures: Picture[];
  selectedId: string | null;
  placement: Placement | null;
  // On floors and roofs, lay the picture flat instead of standing it up.
  layFlat: boolean;
  // Edit mode: pictures can be selected and dragged.
  editable: boolean;
  // Width of a picture made by dropping a file.
  dropWidth: number;
  // Set while a picture is dragged, so the drag doesn't also turn the view.
  lookBlockedRef: RefObject<boolean>;
  onSelect: (id: string) => void;
  onPlace: (spot: PlacementSpot) => void;
  onResize: (factor: number) => void;
  onMove: (id: string, spot: PlacementSpot) => void;
  onDropFile: (file: File, spot: PlacementSpot | null) => void;
  children: ReactNode;
}) {
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.gl.domElement);
  const surfaces = useRef<Group>(null);
  const raycaster = useMemo(() => new Raycaster(), []);
  const [spot, setSpot] = useState<PlacementSpot | null>(null);
  const [drag, setDrag] = useState<{ id: string; spot: PlacementSpot | null } | null>(null);
  const [dropSpot, setDropSpot] = useState<PlacementSpot | null>(null);
  const grab = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  const placing = placement !== null;

  // The spot under a point of the screen, or null over the sky.
  const trace = useCallback(
    (clientX: number, clientY: number): PlacementSpot | null => {
      const group = surfaces.current;
      if (!group) return null;
      const rect = canvas.getBoundingClientRect();
      pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      for (const hit of raycaster.intersectObject(group, true)) {
        // Trees are not somewhere to put a picture: look past them.
        if (!(hit.object instanceof Mesh) || hit.object instanceof InstancedMesh || !isShown(hit.object)) continue;
        return spotFromHit(hit, raycaster.ray.direction, camera, layFlat);
      }
      return null;
    },
    [canvas, camera, raycaster, layFlat],
  );

  // Placing: follow the pointer, put the picture down on a click. Resize
  // with the wheel or [ and ].
  useEffect(() => {
    if (!placing) return;
    let frame = 0;
    let down: { x: number; y: number } | null = null;
    const onPointerMove = (event: PointerEvent) => {
      lastPointer.current = { x: event.clientX, y: event.clientY };
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSpot(trace(event.clientX, event.clientY)));
    };
    const onPointerDown = (event: PointerEvent) => {
      down = { x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!down || event.button !== 0) return;
      const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      down = null;
      if (moved > CLICK_SLOP) return;
      const target = trace(event.clientX, event.clientY);
      if (target) onPlace(target);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      onResize(Math.exp(-event.deltaY * 0.0015));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event)) return;
      if (event.code === "BracketRight" || event.code === "Equal" || event.code === "NumpadAdd") onResize(1.1);
      else if (event.code === "BracketLeft" || event.code === "Minus" || event.code === "NumpadSubtract") onResize(1 / 1.1);
    };
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [placing, canvas, trace, onPlace, onResize]);

  // Re-trace when "lay flat" is switched, so the preview updates without
  // moving the mouse; clear the preview when placing ends.
  useEffect(() => {
    const last = lastPointer.current;
    setSpot(placing && last ? trace(last.x, last.y) : null);
  }, [placing, trace]);

  // Dragging a placed picture to another spot.
  const onGrab = (picture: Picture, event: ThreeEvent<PointerEvent>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    grab.current = { id: picture.id, x: event.clientX, y: event.clientY, moved: false };
    lookBlockedRef.current = true;
    setCursor(canvas, "grabbing");
    onSelect(picture.id);
  };
  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const held = grab.current;
      if (!held) return;
      if (!held.moved && Math.hypot(event.clientX - held.x, event.clientY - held.y) < CLICK_SLOP) return;
      held.moved = true;
      setDrag({ id: held.id, spot: trace(event.clientX, event.clientY) });
    };
    const onPointerUp = (event: PointerEvent) => {
      const held = grab.current;
      if (!held) return;
      grab.current = null;
      lookBlockedRef.current = false;
      setCursor(canvas, "");
      setDrag(null);
      if (!held.moved) return;
      const target = trace(event.clientX, event.clientY);
      if (target) onMove(held.id, target);
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [canvas, trace, onMove, lookBlockedRef]);

  // Dropping an image file, or a picture from the editor's list, onto the
  // view. A frame shows where it will land while dragging over.
  useEffect(() => {
    const accepts = (event: DragEvent) => {
      const types = event.dataTransfer?.types ?? [];
      return types.includes("Files") || types.includes(PICTURE_DRAG_TYPE);
    };
    const onDragOver = (event: DragEvent) => {
      if (!accepts(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const moving = event.dataTransfer!.types.includes(PICTURE_DRAG_TYPE);
      event.dataTransfer!.dropEffect = moving ? "move" : "copy";
      setDropSpot(trace(event.clientX, event.clientY));
    };
    const onDragLeave = () => setDropSpot(null);
    const onDrop = (event: DragEvent) => {
      if (!accepts(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setDropSpot(null);
      const target = trace(event.clientX, event.clientY);
      const id = event.dataTransfer!.getData(PICTURE_DRAG_TYPE);
      if (id) {
        if (target) onMove(id, target);
        return;
      }
      const file = firstImageFile(event.dataTransfer);
      if (file) onDropFile(file, target);
    };
    canvas.addEventListener("dragover", onDragOver);
    canvas.addEventListener("dragleave", onDragLeave);
    canvas.addEventListener("drop", onDrop);
    return () => {
      canvas.removeEventListener("dragover", onDragOver);
      canvas.removeEventListener("dragleave", onDragLeave);
      canvas.removeEventListener("drop", onDrop);
    };
  }, [canvas, trace, onMove, onDropFile]);

  const grabbable = editable && !placing;
  return (
    <>
      <group ref={surfaces}>{children}</group>
      {pictures
        .filter((picture) => picture.id !== placement?.pictureId)
        .map((picture) => (
          <PlacedPicture
            key={picture.id}
            picture={picture}
            spot={drag?.id === picture.id ? drag.spot : undefined}
            selected={picture.id === selectedId}
            onGrab={grabbable ? onGrab : undefined}
          />
        ))}
      {placement && spot && <GhostPicture image={placement.imageUrl} width={placement.width} height={placement.height} spot={spot} />}
      {dropSpot && <GhostPicture width={dropWidth} height={dropWidth * 0.75} spot={dropSpot} />}
    </>
  );
}

// Exposed for the editor: turns a picture in its own plane (wall pictures)
// or about the vertical (signboards).
export function turnPicture(picture: Picture, radians: number): Quat {
  const current = new Quaternion(...picture.quaternion);
  const axis = picture.mount === "stand" ? UP : new Vector3(0, 0, 1);
  const step = new Quaternion().setFromAxisAngle(axis, radians);
  return (picture.mount === "stand" ? step.multiply(current) : current.multiply(step)).toArray() as Quat;
}

