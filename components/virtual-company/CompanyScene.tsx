"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Sky } from "@react-three/drei";
import { Vector3, type DirectionalLight } from "three";
import { BUILDINGS } from "@/lib/virtual-company/buildings";
import CampusBuilding from "./CampusBuilding";
import CampusEnvironment from "./CampusEnvironment";
import CompanyHud from "./CompanyHud";
import CompanyMinimap from "./CompanyMinimap";
import ExplorerControls, { type ExploreMode } from "./ExplorerControls";

// Mid-morning sun from the south-east, so the building fronts are lit.
const SUN_DIRECTION = new Vector3(0.48, 0.74, 0.47).normalize();
const SUN_POSITION = SUN_DIRECTION.toArray();
const HORIZON_COLOR = "#cfe1f1";

// Half-width of the area covered by the shadow map: tight around the visitor
// on the ground for crisp shadows, the whole site from the air.
const SHADOW_RANGE: Record<ExploreMode, number> = { walk: 90, fly: 240 };

const viewDirection = new Vector3();

// The sun. Its shadow map follows the camera, in whole steps so that shadow
// edges don't shimmer as the view moves.
function Sun({ mode }: { mode: ExploreMode }) {
  const light = useRef<DirectionalLight>(null);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    const sun = light.current;
    if (!sun) return;
    scene.add(sun.target);
    return () => {
      scene.remove(sun.target);
    };
  }, [scene]);

  useEffect(() => {
    const sun = light.current;
    if (!sun) return;
    const range = SHADOW_RANGE[mode];
    const shadowCamera = sun.shadow.camera;
    shadowCamera.left = -range;
    shadowCamera.right = range;
    shadowCamera.top = range;
    shadowCamera.bottom = -range;
    shadowCamera.updateProjectionMatrix();
  }, [mode]);

  useFrame(({ camera }) => {
    const sun = light.current;
    if (!sun) return;
    const range = SHADOW_RANGE[mode];
    const step = range / 24;
    // Centre the shadows a little ahead of the camera.
    camera.getWorldDirection(viewDirection);
    const ahead = mode === "walk" ? range * 0.35 : 0;
    const x = Math.round((camera.position.x + viewDirection.x * ahead) / step) * step;
    const z = Math.round((camera.position.z + viewDirection.z * ahead) / step) * step;
    sun.target.position.set(x, 0, z);
    sun.target.updateMatrixWorld();
    sun.position.set(x, 0, z).addScaledVector(SUN_DIRECTION, 320);
  });

  return (
    <directionalLight
      ref={light}
      castShadow
      color="#fff1dc"
      intensity={3.1}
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

export default function CompanyScene() {
  const [mode, setMode] = useState<ExploreMode>("walk");
  const [firstPerson, setFirstPerson] = useState(false);
  const mapDotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.code === "KeyF") setMode((current) => (current === "walk" ? "fly" : "walk"));
      else if (event.code === "KeyV") setFirstPerson((current) => !current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <Canvas shadows="percentage" dpr={[1, 1.75]} gl={{ toneMappingExposure: 0.62 }}>
        <fog attach="fog" args={[HORIZON_COLOR, 260, 1700]} />
        <SkyDome distance={4000} />
        {/* The sky doubles as the light source for reflections and fill. */}
        <Environment resolution={256} frames={1} far={2000} environmentIntensity={0.55}>
          <SkyDome distance={1000} />
        </Environment>
        <hemisphereLight args={["#dcebfb", "#a9b79a", 0.35]} />
        <Sun mode={mode} />

        <CampusEnvironment />
        {BUILDINGS.map((building) => (
          <CampusBuilding key={building.id} building={building} />
        ))}
        <ExplorerControls mode={mode} firstPerson={firstPerson} mapDotRef={mapDotRef} />
      </Canvas>

      <CompanyHud
        mode={mode}
        firstPerson={firstPerson}
        onToggleMode={() => setMode((current) => (current === "walk" ? "fly" : "walk"))}
        onToggleView={() => setFirstPerson((current) => !current)}
      />
      <CompanyMinimap buildings={BUILDINGS} playerDotRef={mapDotRef} />
    </>
  );
}
