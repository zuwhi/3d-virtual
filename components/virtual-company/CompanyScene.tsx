"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Sky } from "@react-three/drei";
import { Vector3, type DirectionalLight } from "three";
import { BUILDINGS } from "@/lib/virtual-company/buildings";
import { PICTURE_WIDTH, isTyping } from "@/lib/virtual-company/annotations";
import { createRoom, fromRoomFrame, type Room } from "@/lib/virtual-company/interior";
import BuildingInterior from "./BuildingInterior";
import { BuildingLabelLayer, BuildingLabelProjector, useLabelRegistry } from "./BuildingLabels";
import CampusBuildings from "./CampusBuilding";
import { markShadowsDirty, setShadowsOnDemand, updateShadows } from "./renderState";
import CampusEnvironment from "./CampusEnvironment";
import CompanyHud from "./CompanyHud";
import CompanyMinimap from "./CompanyMinimap";
import type { EditorTab } from "./EditorPanel";
import ExplorerControls from "./ExplorerControls";
import { PerformancePanel, PerformanceProbe, usePerformanceStats } from "./PerformanceMonitor";
import { useAnnotations } from "./useAnnotations";
import WallPictures from "./WallPictures";

// The editor is only downloaded when edit mode is first opened.
const EditorPanel = dynamic(() => import("./EditorPanel"), { ssr: false });

// Mid-morning sun from the south-east, so the building fronts are lit.
const SUN_DIRECTION = new Vector3(0.48, 0.74, 0.47).normalize();
const SUN_POSITION = SUN_DIRECTION.toArray();
const HORIZON_COLOR = "#cfe1f1";

// Half-width of the area covered by the shadow map: tight around the camera
// near the ground for crisp shadows, the whole site from high up.
const shadowRange = (height: number) => (height < 30 ? 90 : 240);

const viewDirection = new Vector3();

// The sun. Its shadow map follows the camera, in whole steps so that shadow
// edges don't shimmer as the view moves.
function Sun({ indoor }: { indoor: boolean }) {
  const light = useRef<DirectionalLight>(null);
  const scene = useThree((state) => state.scene);
  const gl = useThree((state) => state.gl);
  const range = useRef(0);
  const spot = useRef({ x: NaN, z: NaN });

  // The scene is static, so the shadow map is redrawn only when it can
  // have changed (see renderState.ts) rather than on every frame.
  useEffect(() => {
    setShadowsOnDemand(gl, true);
    return () => setShadowsOnDemand(gl, false);
  }, [gl]);
  useEffect(() => markShadowsDirty(), [indoor]);

  useEffect(() => {
    const sun = light.current;
    if (!sun) return;
    scene.add(sun.target);
    return () => {
      scene.remove(sun.target);
    };
  }, [scene]);

  useFrame(({ camera }) => {
    const sun = light.current;
    if (!sun) return;
    const wanted = shadowRange(camera.position.y);
    if (wanted !== range.current) {
      range.current = wanted;
      const shadowCamera = sun.shadow.camera;
      shadowCamera.left = -wanted;
      shadowCamera.right = wanted;
      shadowCamera.top = wanted;
      shadowCamera.bottom = -wanted;
      shadowCamera.updateProjectionMatrix();
      markShadowsDirty();
    }
    const step = wanted / 24;
    // Near the ground, centre the shadows a little ahead of the camera.
    camera.getWorldDirection(viewDirection);
    const ahead = wanted < 240 ? wanted * 0.35 : 0;
    const x = Math.round((camera.position.x + viewDirection.x * ahead) / step) * step;
    const z = Math.round((camera.position.z + viewDirection.z * ahead) / step) * step;
    if (x !== spot.current.x || z !== spot.current.z) {
      spot.current = { x, z };
      markShadowsDirty();
    }
    updateShadows(gl);
    sun.target.position.set(x, 0, z);
    sun.target.updateMatrixWorld();
    sun.position.set(x, 0, z).addScaledVector(SUN_DIRECTION, 320);
  });

  return (
    <directionalLight
      ref={light}
      castShadow={!indoor}
      color="#fff1dc"
      intensity={indoor ? 1.1 : 3.1}
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.08}
    >
      <orthographicCamera attach="shadow-camera" args={[-90, 90, 90, -90, 10, 700]} />
    </directionalLight>
  );
}

function SkyDome({ distance }: { distance: number }) {
  return (
    <Sky
      distance={distance}
      sunPosition={SUN_POSITION}
      turbidity={5}
      rayleigh={1.1}
      mieCoefficient={0.004}
      mieDirectionalG={0.82}
    />
  );
}

// Default width of a new picture: posters inside, banners outside.
const INDOOR_PICTURE_WIDTH = 1.5;
const BUILDING_BY_ID = new Map(BUILDINGS.map((building) => [building.id, building]));

// Pixel ratio: the screen's, up to MAX_PIXEL_RATIO, lowered in steps while
// frames come too slowly and raised again when there is headroom.
const MAX_PIXEL_RATIO = 1.75;
const MIN_PIXEL_RATIO = 1;

function AdaptivePixelRatio() {
  const setDpr = useThree((state) => state.setDpr);
  const gl = useThree((state) => state.gl);
  const sampler = useRef({ frames: 0, time: 0, cooldown: 0 });
  useFrame((_, delta) => {
    // Only consecutive frames say anything about speed: on demand, a long
    // gap just means nothing changed.
    if (delta > 0.25) return;
    const s = sampler.current;
    s.frames += 1;
    s.time += delta;
    s.cooldown -= delta;
    if (s.frames < 30) return;
    const fps = s.frames / s.time;
    s.frames = 0;
    s.time = 0;
    if (s.cooldown > 0) return;
    const current = gl.getPixelRatio();
    const best = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    if (fps < 40 && current > MIN_PIXEL_RATIO) {
      setDpr(Math.max(MIN_PIXEL_RATIO, current - 0.25));
      s.cooldown = 2;
    } else if (fps > 57 && current < best) {
      setDpr(Math.min(best, current + 0.25));
      s.cooldown = 4;
    }
  });
  return null;
}

// First image file among pasted or dropped items.
function firstImage(items: DataTransfer | null): File | null {
  if (!items) return null;
  for (const file of Array.from(items.files)) if (file.type.startsWith("image/")) return file;
  return null;
}

export default function CompanyScene() {
  const [labelsVisible, setLabelsVisible] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editorTab, setEditorTab] = useState<EditorTab>("pictures");
  const [layFlat, setLayFlat] = useState(false);
  // The building being visited, and the one the visitor stands next to.
  const [room, setRoom] = useState<Room | null>(null);
  const [nearby, setNearby] = useState<{ id: string; x: number; z: number } | null>(null);
  const [showPerformance, setShowPerformance] = useState(false);
  // Building clusters still being generated (progressive loading).
  const [loading, setLoading] = useState<{ ready: number; total: number } | null>({ ready: 0, total: 1 });
  const performanceStats = usePerformanceStats();
  const mapDotRef = useRef<HTMLDivElement>(null);
  const lookBlocked = useRef(false);
  const labelRegistry = useLabelRegistry();
  const showLabels = (labelsVisible || editing) && !room;
  const pictureWidth = room ? INDOOR_PICTURE_WIDTH : PICTURE_WIDTH.wall;
  const annotations = useAnnotations(pictureWidth);
  const { placement, startPlacing, cancelPlacing, setSelectedId } = annotations;

  // Leaving edit mode drops whatever was being placed or selected.
  const setEditMode = useCallback(
    (value: boolean) => {
      setEditing(value);
      if (!value) {
        cancelPlacing();
        setSelectedId(null);
      }
    },
    [cancelPlacing, setSelectedId],
  );

  // Goes into a building, through the wall nearest to `from` (by default
  // its front).
  const enterBuilding = useCallback((id: string, from?: [number, number]) => {
    const building = BUILDING_BY_ID.get(id);
    if (!building) return;
    setNearby(null);
    setRoom(createRoom(building, from ?? fromRoomFrame(building, 0, building.size[1])));
  }, []);
  const leaveBuilding = useCallback(() => setRoom(null), []);

  // A pasted or dropped image starts placing it straight away.
  useEffect(() => {
    const begin = (file: File) => {
      setEditorTab("pictures");
      setEditing(true);
      void startPlacing(file, file.name);
    };
    // (Drops onto the 3D view itself are handled there, at the drop point.)
    const onPaste = (event: ClipboardEvent) => {
      if (isTyping(event)) return;
      const file = firstImage(event.clipboardData);
      if (!file) return;
      event.preventDefault();
      begin(file);
    };
    const onDragOver = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    };
    const onDrop = (event: DragEvent) => {
      const file = firstImage(event.dataTransfer);
      if (!file) return;
      event.preventDefault();
      begin(file);
    };
    window.addEventListener("paste", onPaste);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [startPlacing]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || isTyping(event)) return;
      if (event.code === "KeyE") {
        if (room) leaveBuilding();
        else if (nearby) enterBuilding(nearby.id, [nearby.x, nearby.z]);
      } else if (event.code === "KeyM") setShowPerformance((current) => !current);
      else if (event.code === "KeyL") setLabelsVisible((current) => !current);
      else if (event.code === "KeyP") setEditMode(!editing);
      else if (event.code === "Escape") {
        if (placement) cancelPlacing();
        else setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [placement, editing, cancelPlacing, setSelectedId, setEditMode, room, nearby, enterBuilding, leaveBuilding]);

  return (
    <>
      {/* Drawn on demand: only when the view or the scene changes, so a still
          view costs no GPU time. */}
      <Canvas
        frameloop="demand"
        shadows="percentage"
        dpr={[MIN_PIXEL_RATIO, MAX_PIXEL_RATIO]}
        gl={{ toneMappingExposure: 0.62, powerPreference: "high-performance" }}
      >
        <AdaptivePixelRatio />
        <fog attach="fog" args={[HORIZON_COLOR, 260, 1700]} />
        <SkyDome distance={4000} />
        {/* The sky doubles as the light source for reflections and fill. */}
        <Environment resolution={256} frames={1} far={2000} environmentIntensity={0.55}>
          <SkyDome distance={1000} />
        </Environment>
        <hemisphereLight args={["#dcebfb", "#a9b79a", 0.35]} />
        <Sun indoor={room !== null} />
        <PerformanceProbe stats={performanceStats} />
        {/* Light fittings inside a building. */}
        {room && <ambientLight color="#fff7ea" intensity={1.1} />}

        {/* Pictures go onto the ground and the buildings. */}
        <WallPictures
          pictures={annotations.pictures}
          selectedId={annotations.selectedId}
          placement={placement}
          layFlat={layFlat}
          editable={editing}
          dropWidth={pictureWidth}
          lookBlockedRef={lookBlocked}
          onSelect={setSelectedId}
          onPlace={annotations.place}
          onResize={annotations.resizePlacement}
          onMove={annotations.movePicture}
          onDropFile={(file, spot) => {
            setEditorTab("pictures");
            setEditing(true);
            void annotations.dropPicture(file, spot, pictureWidth);
          }}
        >
          {/* The campus is hidden, not unmounted, while inside a building. */}
          <group visible={!room}>
            <CampusEnvironment />
            <CampusBuildings onProgress={(ready, total) => setLoading(ready < total ? { ready, total } : null)} />
          </group>
          {room && <BuildingInterior room={room} />}
        </WallPictures>
        {showLabels && <BuildingLabelProjector registry={labelRegistry} />}
        <ExplorerControls
          mapDotRef={mapDotRef}
          freeCursor={editing}
          placing={placement !== null}
          room={room}
          lookBlockedRef={lookBlocked}
          onNearBuilding={(id, x, z) => setNearby(id ? { id, x, z } : null)}
        />
      </Canvas>

      {showLabels && (
        <BuildingLabelLayer
          registry={labelRegistry}
          editable={editing && !placement}
          nameOf={annotations.nameOf}
          onRename={annotations.renameBuilding}
        />
      )}
      <CompanyHud
        labelsVisible={labelsVisible}
        editing={editing}
        nearbyName={nearby ? annotations.nameOf(nearby.id) : null}
        insideName={room ? annotations.nameOf(room.building.id) : null}
        onEnter={() => nearby && enterBuilding(nearby.id, [nearby.x, nearby.z])}
        onLeave={leaveBuilding}
        onToggleLabels={() => setLabelsVisible((current) => !current)}
        onToggleEditing={() => setEditMode(!editing)}
        notice={editing ? null : annotations.error}
        onDismissNotice={() => annotations.setError(null)}
      />
      {editing && (
        <EditorPanel
          annotations={annotations}
          tab={editorTab}
          onTab={setEditorTab}
          layFlat={layFlat}
          onLayFlat={setLayFlat}
          insideId={room?.building.id ?? null}
          onEnterBuilding={(id) => enterBuilding(id)}
          onClose={() => setEditMode(false)}
        />
      )}
      {showPerformance && <PerformancePanel stats={performanceStats} />}
      {loading && (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-10 flex justify-center">
          <div className="rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm backdrop-blur">
            Loading buildings… {Math.round((loading.ready / loading.total) * 100)}%
          </div>
        </div>
      )}
      <CompanyMinimap buildings={BUILDINGS} playerDotRef={mapDotRef} />
    </>
  );
}
