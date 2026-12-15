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

// One texture per canvas; materials that tile it at other sizes get copies
// sharing its image, so each canvas is uploaded to the GPU only once.
const canvasTextures = new WeakMap<HTMLCanvasElement, Texture>();

function texture(canvas: HTMLCanvasElement, tileX: number, tileY: number, color = true): Texture {
  let base = canvasTextures.get(canvas);
  if (!base) {
    base = new CanvasTexture(canvas);
    base.wrapS = RepeatWrapping;
    base.wrapT = RepeatWrapping;
    base.anisotropy = 8;
    canvasTextures.set(canvas, base);
  }
  const result = base.clone();
  result.repeat.set(1 / tileX, 1 / tileY);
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

// Solar module: dark cells in a silver frame, split into a 6 x 10 grid.
const solarCells: Painter = (context, size) => {
  context.fillStyle = "#c9d0d8";
  context.fillRect(0, 0, size, size);
  context.fillStyle = "#1c2b55";
  context.fillRect(3, 3, size - 6, size - 6);
  context.strokeStyle = "rgba(140,165,210,0.45)";
  context.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const x = 3 + ((size - 6) * i) / 6;
    context.beginPath();
    context.moveTo(x, 3);
    context.lineTo(x, size - 3);
    context.stroke();
  }
  for (let i = 1; i < 10; i++) {
    const y = 3 + ((size - 6) * i) / 10;
    context.beginPath();
    context.moveTo(3, y);
    context.lineTo(size - 3, y);
    context.stroke();
  }
};

// Weathered precast concrete: grey grain, rain streaks running down from
// the top, and dirt darkening the top edge.
const weatheredConcrete: Painter = (context, size, random) => {
  speckle(176, 26, 7000)(context, size, random);
  for (let i = 0; i < 70; i++) {
    context.fillStyle = `rgba(30,30,28,${0.03 + random() * 0.07})`;
    const x = random() * size;
    context.fillRect(x, 0, 1 + random() * 4, size * (0.3 + random() * 0.7));
  }
  for (let i = 0; i < 10; i++) {
    context.fillStyle = `rgba(235,235,230,${0.04 + random() * 0.05})`;
    context.beginPath();
    context.arc(random() * size, random() * size, 12 + random() * 30, 0, Math.PI * 2);
    context.fill();
  }
  const dirt = context.createLinearGradient(0, 0, 0, size * 0.25);
  dirt.addColorStop(0, "rgba(20,20,18,0.28)");
  dirt.addColorStop(1, "rgba(20,20,18,0)");
  context.fillStyle = dirt;
  context.fillRect(0, 0, size, size * 0.25);
};

// Rubble-stone footing: dark rounded stones set in mortar.
const rubbleStone: Painter = (context, size, random) => {
  context.fillStyle = "#6e6d68";
  context.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const v = 55 + random() * 70;
    context.fillStyle = `rgb(${v},${v},${v - 4})`;
    context.strokeStyle = "rgba(25,25,22,0.6)";
    context.lineWidth = 1.5;
    context.beginPath();
    context.ellipse(random() * size, random() * size, 7 + random() * 11, 5 + random() * 8, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
    context.stroke();
  }
};

// Railing panel: dark vertical bars between a top and a bottom rail, on a
// transparent background.
const railing: Painter = (context, size) => {
  context.clearRect(0, 0, size, size);
  context.fillStyle = "rgba(58,64,74,1)";
  for (let x = 2; x < size; x += size / 8) context.fillRect(x, 0, 3, size);
  context.fillRect(0, 0, size, 5);
  context.fillRect(0, size - 5, size, 5);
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

// Face brick in stretcher bond: orange-red bricks of slightly varying tone
// in pale mortar. 4 bricks across and 8 courses down.
const bricks: Painter = (context, size, random) => {
  context.fillStyle = "#d8d0c6";
  context.fillRect(0, 0, size, size);
  const rows = 8;
  const columns = 4;
  const height = size / rows;
  const width = size / columns;
  for (let row = 0; row < rows; row++) {
    const offset = row % 2 ? width / 2 : 0;
    for (let column = -1; column < columns; column++) {
      const tone = random();
      context.fillStyle = `rgb(${184 + tone * 28},${96 + tone * 22},${66 + tone * 16})`;
      context.fillRect(column * width + offset + 1, row * height + 1, width - 2, height - 2);
    }
  }
};

// Trapezoidal roof sheet on a parking shed, as in the aerial photo: ribs
// running down the slope (along V), in faded sheets of slightly different
// tone, with rust patches and replaced maroon sheets. The canvas covers
// PARKING_SHEET metres each way so the patches don't visibly repeat.
const PARKING_SHEET = 16;
const shedRoof =
  (base: [number, number, number], rust: number, maroon: number): Painter =>
  (context, size, random) => {
    const metre = size / PARKING_SHEET;
    // Sheets about a metre wide, each a little lighter or darker.
    for (let x = 0; x < size; x += metre) {
      const shift = (random() - 0.5) * 22;
      context.fillStyle = `rgb(${base[0] + shift},${base[1] + shift},${base[2] + shift})`;
      context.fillRect(x, 0, metre + 1, size);
    }
    // Replaced sheets: whole sheets, a few metres down the slope.
    for (let i = 0; i < maroon; i++) {
      context.fillStyle = `rgb(${124 + random() * 18},${52 + random() * 10},${50 + random() * 8})`;
      const width = Math.ceil(random() * 3) * metre;
      context.fillRect(Math.floor((random() * size) / metre) * metre, random() * size, width, (2 + random() * 5) * metre);
    }
    // Rust: dull brown streaks running down the slope, in small clusters.
    for (let i = 0; i < rust; i++) {
      const cx = random() * size;
      const cy = random() * size;
      const streaks = 2 + Math.floor(random() * 5);
      for (let j = 0; j < streaks; j++) {
        context.fillStyle = `rgba(${150 + random() * 22},${92 + random() * 18},${68 + random() * 12},${0.55 + random() * 0.35})`;
        context.fillRect(cx + (random() - 0.5) * 2.5 * metre, cy + (random() - 0.5) * 1.5 * metre, (0.15 + random() * 0.6) * metre, (0.6 + random() * 2.4) * metre);
      }
    }
    // Trapezoid ribs every 25 cm: a dark and a light line each.
    const rib = metre / 4;
    for (let x = 0; x < size; x += rib) {
      context.fillStyle = "rgba(0,0,0,0.16)";
      context.fillRect(x, 0, Math.max(1, rib * 0.18), size);
      context.fillStyle = "rgba(255,255,255,0.12)";
      context.fillRect(x + rib * 0.2, 0, Math.max(1, rib * 0.14), size);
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

// Dimensions, in metres, of the two rectangular signboards mounted on Building
// A's front gable wall (kept in sync between the texture repeat and geometry).
export const SIGN_A_LEFT = { width: 2.8, height: 2.0 } as const;
export const SIGN_A_CENTER = { width: 3.8, height: 2.0 } as const;

// Non-repeating canvas texture scaled to fit a single face of width x height
// metres (UVs from ModelBuilder are in metres).
function boardTexture(width: number, height: number, draw: (context: CanvasRenderingContext2D, w: number, h: number) => void): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = Math.round((512 * height) / width);
  draw(canvas.getContext("2d")!, canvas.width, canvas.height);
  const tex = new CanvasTexture(canvas);
  tex.wrapS = ClampToEdgeWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.repeat.set(1 / width, 1 / height);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Left white-and-blue safety/info signboard on Building A's front wall.
function paintBoardALeft(context: CanvasRenderingContext2D, w: number, h: number) {
  context.fillStyle = "#b8c2cf";
  context.fillRect(0, 0, w, h);
  context.fillStyle = "#f7f9fc";
  context.fillRect(10, 10, w - 20, h - 20);
  // Blue header stripe.
  context.fillStyle = "#195cc9";
  context.fillRect(24, 24, w - 48, h * 0.14);
  context.fillStyle = "#ffffff";
  context.font = "bold 24px Arial, Helvetica, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("SAFETY FIRST", w / 2, 24 + h * 0.07);
  // Stylized blue graphic / safety silhouette on the right half.
  context.fillStyle = "#2b74d9";
  context.fillRect(w * 0.52, h * 0.25, w * 0.36, h * 0.44);
  context.fillStyle = "#e6f0fc";
  context.beginPath();
  context.arc(w * 0.7, h * 0.43, h * 0.12, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#174ea6";
  context.fillRect(w * 0.56, h * 0.56, w * 0.28, h * 0.08);
  // Info text lines on the left half.
  context.fillStyle = "#334155";
  for (let i = 0; i < 5; i++) {
    const lineW = w * (i % 2 === 0 ? 0.34 : 0.27);
    context.fillRect(32, h * (0.28 + i * 0.085), lineW, 10);
  }
  // Bottom blue accent footer.
  context.fillStyle = "#195cc9";
  context.fillRect(24, h - 42, w - 48, 18);
}

// Center multi-panel visual board between the two doors on Building A.
function paintBoardACenter(context: CanvasRenderingContext2D, w: number, h: number) {
  context.fillStyle = "#bcc5d1";
  context.fillRect(0, 0, w, h);
  context.fillStyle = "#ffffff";
  context.fillRect(8, 8, w - 16, h - 16);
  const pad = 18;
  const gap = 12;
  const panelW = (w - pad * 2 - gap * 2) / 3;
  const panelH = h - pad * 2;
  // Left panel: warm red/orange safety graphic.
  const x0 = pad;
  context.fillStyle = "#d93b2b";
  context.fillRect(x0, pad, panelW, panelH * 0.24);
  context.fillStyle = "#f4ece6";
  context.fillRect(x0, pad + panelH * 0.24, panelW, panelH * 0.76);
  context.fillStyle = "#ea580c";
  context.beginPath();
  context.arc(x0 + panelW / 2, pad + panelH * 0.56, panelW * 0.28, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#1e3a8a";
  context.fillRect(x0 + 12, pad + panelH * 0.84, panelW - 24, 12);
  // Middle panel: bright blue & white company visual.
  const x1 = x0 + panelW + gap;
  context.fillStyle = "#1b5ec9";
  context.fillRect(x1, pad, panelW, panelH * 0.24);
  context.fillStyle = "#eff6ff";
  context.fillRect(x1, pad + panelH * 0.24, panelW, panelH * 0.76);
  context.fillStyle = "#2563eb";
  context.fillRect(x1 + 14, pad + panelH * 0.34, panelW - 28, panelH * 0.34);
  context.fillStyle = "#f59e0b";
  context.fillRect(x1 + 22, pad + panelH * 0.74, panelW - 44, 14);
  // Right panel: yellow/red/blue K3 / 5S visual.
  const x2 = x1 + panelW + gap;
  context.fillStyle = "#eab308";
  context.fillRect(x2, pad, panelW, panelH * 0.24);
  context.fillStyle = "#f8fafc";
  context.fillRect(x2, pad + panelH * 0.24, panelW, panelH * 0.76);
  context.fillStyle = "#dc2626";
  context.beginPath();
  context.moveTo(x2 + panelW / 2, pad + panelH * 0.32);
  context.lineTo(x2 + panelW * 0.8, pad + panelH * 0.76);
  context.lineTo(x2 + panelW * 0.2, pad + panelH * 0.76);
  context.closePath();
  context.fill();
  context.fillStyle = "#1e40af";
  context.fillRect(x2 + 12, pad + panelH * 0.84, panelW - 24, 12);
}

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
  const parkingSheet = (canvas: HTMLCanvasElement) =>
    new MeshStandardMaterial({
      map: texture(canvas, PARKING_SHEET, PARKING_SHEET),
      metalness: 0.3,
      roughness: 0.6,
      side: DoubleSide,
    });

  const shade = texture(paint(64, 1, groundShade), 1, GROUND_SHADE_WIDTH);
  shade.wrapT = ClampToEdgeWrapping;

  return {
    // Roofs
    // Bright sky-blue sheet, as on every roof in the render and drone photo.
    roofBlue: sheetMetal("#3790d4"),
    roofLightBlue: sheetMetal("#58ade6"),
    // Brighter sky blue for Buildings A, B and C, and lighter blue for their
    // barrel-vaulted covered lanes, matching the front reference photo.
    roofSkyBlue: sheetMetal("#41a4eb"),
    roofVaultBlue: sheetMetal("#6bc3f6"),
    roofDark: new MeshStandardMaterial({
      color: "#39404d",
      map: texture(tileCanvas, 4, 0.45),
      roughness: 0.78,
      metalness: 0.1,
      side: DoubleSide,
    }),
    // Hipped roofs: navy (main office, courtyard office) and grey (Mabes).
    roofNavy: new MeshStandardMaterial({
      color: "#2f3f86",
      map: texture(tileCanvas, 4, 0.45),
      roughness: 0.6,
      metalness: 0.25,
      side: DoubleSide,
    }),
    roofGrey: new MeshStandardMaterial({
      color: "#7a8089",
      map: texture(tileCanvas, 4, 0.45),
      roughness: 0.8,
      metalness: 0.1,
      side: DoubleSide,
    }),
    solar: new MeshStandardMaterial({
      map: texture(paint(64, 29, solarCells), 1.05, 1.75),
      roughness: 0.22,
      metalness: 0.6,
      envMapIntensity: 1.2,
    }),
    // Walls
    cladBlue: cladding("#2f74c4"),
    cladWhite: cladding("#f0f3f7"),
    // Royal blue lower dado, barge boards, awnings and Building B's wide gate
    // (kept out of the distance-culled DETAIL layer in CampusBuilding).
    royalBlue: painted("#1658c7", 0.48, 0.22),
    gatePanelBlue: cladding("#1555c2"),
    recessDark: painted("#0c1421", 0.96, 0),
    recessWall: painted("#1f2e45", 0.88, 0.05),
    posterA1: new MeshStandardMaterial({
      map: boardTexture(SIGN_A_LEFT.width, SIGN_A_LEFT.height, paintBoardALeft),
      roughness: 0.55,
      metalness: 0.05,
    }),
    posterA2: new MeshStandardMaterial({
      map: boardTexture(SIGN_A_CENTER.width, SIGN_A_CENTER.height, paintBoardACenter),
      roughness: 0.55,
      metalness: 0.05,
    }),
    curbBlack: painted("#1b1f26", 0.88, 0),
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
      color: "#cfe2f2",
      roughness: 0.3,
      metalness: 0.05,
      emissive: "#a9c6e0",
      emissiveIntensity: 0.12,
    }),
    door: painted("#2f5486", 0.5, 0.3),
    // Trim and structure
    trimBlue: painted("#2f65a6", 0.5, 0.4),
    white: painted("#f3f4f6", 0.6, 0.1),
    steel: painted("#8d97a5", 0.45, 0.6),
    dark: painted("#2a303a", 0.5, 0.4),
    yellow: painted("#f2b705", 0.6),
    // Light fittings and the exit sign inside buildings.
    lamp: new MeshStandardMaterial({ color: "#ffffff", emissive: "#fff6e0", emissiveIntensity: 1.6, roughness: 0.4 }),
    lampGreen: new MeshStandardMaterial({ color: "#16a34a", emissive: "#22c55e", emissiveIntensity: 1.2, roughness: 0.4 }),
    // Ground
    yard: new MeshStandardMaterial({ color: "#d9dcdf", map: texture(paint(256, 28, slabs), 6, 6), roughness: 0.95 }),
    asphalt: new MeshStandardMaterial({ color: "#9aa0a9", map: texture(asphaltCanvas, 5, 5), roughness: 0.97 }),
    publicRoad: new MeshStandardMaterial({ color: "#868c96", map: texture(asphaltCanvas, 5, 5), roughness: 0.97 }),
    grass: new MeshStandardMaterial({ color: "#78b85d", map: texture(grassCanvas, 7, 7), roughness: 1 }),
    farmland: new MeshStandardMaterial({ color: "#8fc06c", map: texture(grassCanvas, 30, 30), roughness: 1 }),
    roadPaint: painted("#f5f6f7", 0.8),
    linePaint: painted("#f2c21b", 0.8),
    water: new MeshStandardMaterial({ color: "#4d7f94", roughness: 0.12, metalness: 0.3, envMapIntensity: 1.4 }),
    fenceMesh: new MeshStandardMaterial({
      map: texture(paint(64, 2, mesh), 0.6, 0.6),
      transparent: true,
      alphaTest: 0.35,
      side: DoubleSide,
      roughness: 0.6,
      metalness: 0.5,
    }),
    // Boundary wall.
    wallConcrete: new MeshStandardMaterial({
      color: "#a3a39c",
      map: texture(paint(256, 31, weatheredConcrete), 3.6, 2.4),
      roughness: 0.95,
    }),
    rubble: new MeshStandardMaterial({ map: texture(paint(128, 32, rubbleStone), 0.9, 0.9), roughness: 1 }),
    wire: painted("#3a3c40", 0.4, 0.7),
    // Parking sheds: roofs seen from below too, and their steelwork (kept
    // out of the distance-culled "steel" detail layer).
    parkingRoofBlue: parkingSheet(paint(512, 41, shedRoof([160, 196, 234], 5, 0))),
    parkingRoofRusty: parkingSheet(paint(512, 42, shedRoof([160, 196, 234], 16, 3))),
    parkingRoofRed: parkingSheet(paint(512, 43, shedRoof([132, 56, 54], 3, 0))),
    postSteel: painted("#8e9aa8", 0.5, 0.5),
    courtOrange: painted("#e8833a", 0.8),
    courtBlue: painted("#2f7fd3", 0.8),
    // Side gate and monument.
    brick: new MeshStandardMaterial({ map: texture(paint(128, 33, bricks), 0.92, 0.6), roughness: 0.9 }),
    gateBlue: painted("#1f78d1", 0.45, 0.35),
    navy: painted("#1e3767", 0.5, 0.2),
    railing: new MeshStandardMaterial({
      map: texture(paint(64, 3, railing), 1.0, 1.5),
      transparent: true,
      alphaTest: 0.4,
      side: DoubleSide,
      roughness: 0.5,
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
  if (!materials) {
    materials = createMaterials();
    // Named, so they can be told apart when inspecting the scene.
    for (const [key, material] of Object.entries(materials)) material.name = key;
  }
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
    material.name = name;
    tinted.set(name, material);
  }
  return material;
}
