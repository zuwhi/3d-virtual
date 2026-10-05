import {
  CanvasTexture,
  ClampToEdgeWrapping,
  DoubleSide,
  Material,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";

// Materials for the campus. Surfaces get their detail from small textures
// painted on a canvas at start-up (corrugated sheet, concrete, asphalt, ...)
// rather than image files, so nothing has to be downloaded. Geometry UVs are
// in metres; `tile` is how many metres one copy of the texture covers.

// Small deterministic generator, so every load looks the same.
function randomSource(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

type Painter = (context: CanvasRenderingContext2D, size: number, random: () => number) => void;

function paint(size: number, seed: number, painter: Painter): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  painter(canvas.getContext("2d")!, size, randomSource(seed));
  return canvas;
}

function texture(canvas: HTMLCanvasElement, tileX: number, tileY: number, color = true): Texture {
  const result = new CanvasTexture(canvas);
  result.wrapS = RepeatWrapping;
  result.wrapT = RepeatWrapping;
  result.repeat.set(1 / tileX, 1 / tileY);
  result.anisotropy = 8;
  if (color) result.colorSpace = SRGBColorSpace;
  return result;
}

const grey = (value: number) => {
  const v = Math.max(0, Math.min(255, Math.round(value)));
  return `rgb(${v},${v},${v})`;
};

// Speckled surface: a base tone with random lighter and darker grains.
const speckle =
  (base: number, spread: number, grains: number): Painter =>
  (context, size, random) => {
    context.fillStyle = grey(base);
    context.fillRect(0, 0, size, size);
    for (let i = 0; i < grains; i++) {
      context.fillStyle = grey(base + (random() - 0.5) * spread);
      const grain = 1 + random() * 2.5;
      context.fillRect(random() * size, random() * size, grain, grain);
    }
  };

// Profiled metal sheet: ribs running along V, a sine across U, with faint
// streaks so large roofs don't look printed.
const corrugated =
  (ribs: number, depth: number): Painter =>
  (context, size, random) => {
    for (let x = 0; x < size; x++) {
      const wave = Math.sin((x / size) * ribs * Math.PI * 2);
      context.fillStyle = grey(232 + wave * depth);
      context.fillRect(x, 0, 1, size);
    }
    for (let i = 0; i < 26; i++) {
      context.fillStyle = `rgba(0,0,0,${0.02 + random() * 0.05})`;
      context.fillRect(random() * size, 0, 1 + random() * 3, size);
    }
    // A sheet lap line across the ribs.
    context.fillStyle = "rgba(0,0,0,0.16)";
    context.fillRect(0, size - 2, size, 2);
  };

// Horizontal slats (roller shutters, louvres): bands along U.
const slats =
  (count: number, dark: number, light: number): Painter =>
  (context, size) => {
    const band = size / count;
    for (let i = 0; i < count; i++) {
      const gradient = context.createLinearGradient(0, i * band, 0, (i + 1) * band);
      gradient.addColorStop(0, grey(light));
      gradient.addColorStop(0.75, grey((light + dark) / 2));
      gradient.addColorStop(1, grey(dark));
      context.fillStyle = gradient;
      context.fillRect(0, i * band, size, band + 1);
    }
  };

// Cast concrete slabs with a joint around each tile.
const slabs: Painter = (context, size, random) => {
  speckle(226, 26, 5200)(context, size, random);
  for (let i = 0; i < 9; i++) {
    context.fillStyle = `rgba(90,90,90,${0.03 + random() * 0.04})`;
    context.beginPath();
    context.arc(random() * size, random() * size, 10 + random() * 34, 0, Math.PI * 2);
    context.fill();
  }
  context.fillStyle = "rgba(60,60,60,0.5)";
  context.fillRect(0, 0, size, 2);
  context.fillRect(0, 0, 2, size);
};

// Glazed canopy panels: tinted glass in a pale frame.
const framedGlass: Painter = (context, size) => {
  context.fillStyle = "#e9eef3";
  context.fillRect(0, 0, size, size);
  const gradient = context.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, "#7d9cc4");
  gradient.addColorStop(1, "#56779f");
  context.fillStyle = gradient;
  context.fillRect(5, 5, size - 10, size - 10);
};

// Chain-link style fence panel on a transparent background.
const mesh: Painter = (context, size) => {
  context.clearRect(0, 0, size, size);
  context.strokeStyle = "rgba(96,106,120,0.95)";
  context.lineWidth = 1.4;
  for (let i = -size; i < size * 2; i += size / 8) {
    context.beginPath();
    context.moveTo(i, 0);
    context.lineTo(i + size, size);
    context.moveTo(i + size, 0);
    context.lineTo(i, size);
    context.stroke();
  }
};

// Soft dark band used where walls meet the ground.
const groundShade: Painter = (context, size) => {
  const gradient = context.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, "rgba(20,28,40,0.5)");
  gradient.addColorStop(0.35, "rgba(20,28,40,0.2)");
  gradient.addColorStop(1, "rgba(20,28,40,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
};

// Width, in metres, of the shaded band around a building's base.
export const GROUND_SHADE_WIDTH = 2.4;

function createMaterials(): Record<string, Material> {
  const sheet = paint(128, 11, corrugated(4, 20));
  const sheetBump = paint(128, 11, corrugated(4, 110));
  const panel = paint(128, 12, corrugated(2, 9));
  const panelBump = paint(128, 12, corrugated(2, 70));
  const concreteCanvas = paint(256, 21, speckle(214, 30, 5200));
  const asphaltCanvas = paint(256, 22, speckle(196, 46, 9000));
  const grassCanvas = paint(256, 23, speckle(196, 70, 9000));
  const shutterCanvas = paint(64, 24, slats(8, 130, 232));
  const louvreCanvas = paint(64, 25, slats(4, 40, 190));
  const tileCanvas = paint(64, 26, slats(2, 150, 235));

  const sheetMetal = (color: string) =>
    new MeshStandardMaterial({
      color,
      map: texture(sheet, 1, 6),
      bumpMap: texture(sheetBump, 1, 6, false),
      bumpScale: 0.9,
      metalness: 0.35,
      roughness: 0.52,
      // Roof overhangs are seen from underneath.
      side: DoubleSide,
    });
  const cladding = (color: string) =>
    new MeshStandardMaterial({
      color,
      map: texture(panel, 1, 6),
      bumpMap: texture(panelBump, 1, 6, false),
      bumpScale: 0.9,
      metalness: 0.2,
      roughness: 0.62,
    });
  const painted = (color: string, roughness = 0.7, metalness = 0) =>
    new MeshStandardMaterial({ color, roughness, metalness });

  const shade = texture(paint(64, 1, groundShade), 1, GROUND_SHADE_WIDTH);
  shade.wrapT = ClampToEdgeWrapping;

  return {
    // Roofs
    roofBlue: sheetMetal("#3a78bd"),
    roofLightBlue: sheetMetal("#5a97d4"),
    roofDark: new MeshStandardMaterial({
      color: "#39404d",
      map: texture(tileCanvas, 4, 0.45),
      roughness: 0.78,
      metalness: 0.1,
      side: DoubleSide,
    }),
    // Walls
    cladBlue: cladding("#4b83c2"),
    cladWhite: cladding("#e9edf1"),
    render: new MeshStandardMaterial({ color: "#f1f2f3", map: texture(concreteCanvas, 5, 5), roughness: 0.9 }),
    renderGrey: new MeshStandardMaterial({ color: "#c9cdd3", map: texture(concreteCanvas, 5, 5), roughness: 0.9 }),
    concrete: new MeshStandardMaterial({ color: "#bcc1c8", map: texture(concreteCanvas, 4, 4), roughness: 0.95 }),
    // Openings
    shutter: new MeshStandardMaterial({
      color: "#8ea2b8",
      map: texture(shutterCanvas, 4, 0.8),
      bumpMap: texture(shutterCanvas, 4, 0.8, false),
      bumpScale: 1.2,
      metalness: 0.5,
      roughness: 0.45,
    }),
    louvre: new MeshStandardMaterial({ color: "#aeb9c6", map: texture(louvreCanvas, 4, 0.5), roughness: 0.6, metalness: 0.3 }),
    glass: new MeshStandardMaterial({ color: "#27405c", roughness: 0.06, metalness: 0.85, envMapIntensity: 1.5 }),
    // Translucent sheet in roofs and high window bands.
    polycarbonate: new MeshStandardMaterial({
      color: "#e8f0f6",
      roughness: 0.3,
      metalness: 0.05,
      emissive: "#bcd0e2",
      emissiveIntensity: 0.25,
    }),
    canopyGlass: new MeshStandardMaterial({
      map: texture(paint(64, 27, framedGlass), 1.5, 1.5),
      roughness: 0.15,
      metalness: 0.5,
      envMapIntensity: 1.3,
      transparent: true,
      opacity: 0.86,
      side: DoubleSide,
    }),
    door: painted("#2f5486", 0.5, 0.3),
    // Trim and structure
    trimBlue: painted("#2f65a6", 0.5, 0.4),
    white: painted("#f3f4f6", 0.6, 0.1),
    steel: painted("#8d97a5", 0.45, 0.6),
    dark: painted("#2a303a", 0.5, 0.4),
    yellow: painted("#f2b705", 0.6),
    // Ground
    yard: new MeshStandardMaterial({ color: "#d9dcdf", map: texture(paint(256, 28, slabs), 6, 6), roughness: 0.95 }),
    asphalt: new MeshStandardMaterial({ color: "#9aa0a9", map: texture(asphaltCanvas, 5, 5), roughness: 0.97 }),
    publicRoad: new MeshStandardMaterial({ color: "#868c96", map: texture(asphaltCanvas, 5, 5), roughness: 0.97 }),
    grass: new MeshStandardMaterial({ color: "#78b85d", map: texture(grassCanvas, 7, 7), roughness: 1 }),
    farmland: new MeshStandardMaterial({ color: "#8fc06c", map: texture(grassCanvas, 30, 30), roughness: 1 }),
    roadPaint: painted("#f5f6f7", 0.8),
    fenceMesh: new MeshStandardMaterial({
      map: texture(paint(64, 2, mesh), 0.6, 0.6),
      transparent: true,
      alphaTest: 0.35,
      side: DoubleSide,
      roughness: 0.6,
      metalness: 0.5,
    }),
    groundShade: new MeshBasicMaterial({
      map: shade,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  };
}

let materials: Record<string, Material> | null = null;
const tinted = new Map<string, Material>();

// Looks a material up by name. Two families are made on demand from a
// colour: "#rrggbb" is matte ground in that colour (a field), and
// "gloss:#rrggbb" is glossy paint (a car body).
export function getMaterial(name: string): Material {
  materials ??= createMaterials();
  const named = materials[name];
  if (named) return named;
  const gloss = name.startsWith("gloss:#");
  if (!gloss && !name.startsWith("#")) throw new Error(`Unknown campus material "${name}"`);

  let material = tinted.get(name);
  if (!material) {
    const farmland = materials.farmland as MeshStandardMaterial;
    material = gloss
      ? new MeshStandardMaterial({ color: name.slice(6), roughness: 0.35, metalness: 0.55 })
      : new MeshStandardMaterial({ color: name, map: farmland.map, roughness: 1 });
    tinted.set(name, material);
  }
  return material;
}
