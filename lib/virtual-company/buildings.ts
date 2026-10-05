// The buildings of the campus: where each one stands and what kind of
// structure it is. The 3D code builds each exterior from this data.
//
// The layout is reconstructed from the reference images. The top-down view
// gives the footprints and relative positions; the aerial view and the render
// give roof shapes, heights and colours. Where the references show buildings
// joined together, they are separated here by a lane of 5-10 m so every
// building can be walked around. Names are placeholders.

export type BuildingStyle =
  // Steel portal-frame hall: corrugated cladding on a concrete plinth and one
  // pitched roof per bay. `ridge` is the axis the ridges run along, in the
  // building's own frame; roller doors are on the south (ridge z) or east
  // (ridge x) gable end.
  | {
      kind: "hall";
      bays: number;
      ridge: "x" | "z";
      cladding: "blue" | "white";
      roof: "blue" | "lightBlue";
      // Staff building rather than a production hall: glazing and glass
      // doors instead of roller shutters.
      glazed?: boolean;
      // Depth, in metres, of a two-storey office built onto the door end.
      frontOffice?: number;
    }
  // Multi-storey block with ribbon windows; hipped or flat roof.
  | { kind: "office"; storeys: number; roof: "hip" | "flat" }
  // Small glazed guard post.
  | { kind: "kiosk" };

export interface BuildingData {
  id: string;
  name: string;
  // Centre of the footprint, [x, z] in site coordinates.
  position: [number, number];
  // Footprint [width along x, depth along z] before rotation.
  size: [number, number];
  // Rotation around the vertical axis, in radians.
  rotation?: number;
  // Height of the walls up to the eaves.
  height: number;
  style: BuildingStyle;
}

// Main row: six identical halls side by side, linked by glazed canopies.
export const MAIN_HALL = { width: 22, depth: 69, height: 9, pitch: 28, count: 6 } as const;

const mainHalls: BuildingData[] = Array.from({ length: MAIN_HALL.count }, (_, index) => ({
  id: `production-hall-${index + 1}`,
  name: `Production Hall ${index + 1}`,
  position: [MAIN_HALL.width / 2 + index * MAIN_HALL.pitch, MAIN_HALL.depth / 2],
  size: [MAIN_HALL.width, MAIN_HALL.depth],
  height: MAIN_HALL.height,
  style: { kind: "hall", bays: 1, ridge: "z", cladding: "white", roof: "blue" },
}));

export const BUILDINGS: BuildingData[] = [
  ...mainHalls,
  {
    id: "material-warehouse",
    name: "Material Warehouse",
    position: [-32, 2],
    size: [48, 48],
    height: 9,
    style: { kind: "hall", bays: 3, ridge: "z", cladding: "blue", roof: "blue" },
  },
  {
    id: "sample-room",
    name: "Sample Room",
    position: [11.8, -12.2],
    size: [26, 14],
    height: 6,
    style: { kind: "hall", bays: 1, ridge: "x", cladding: "blue", roof: "lightBlue" },
  },
  {
    id: "printing",
    name: "Printing Hall",
    position: [4.5, -46],
    size: [26, 32],
    rotation: 0.38,
    height: 8,
    style: { kind: "hall", bays: 2, ridge: "z", cladding: "blue", roof: "blue" },
  },
  {
    id: "maintenance",
    name: "Maintenance Workshop",
    position: [42, -36],
    size: [24, 22],
    rotation: 0.38,
    height: 6.5,
    style: { kind: "hall", bays: 1, ridge: "x", cladding: "blue", roof: "blue" },
  },
  {
    id: "production-b",
    name: "Production Hall B",
    position: [88, -55],
    size: [60, 72],
    rotation: 0.25,
    height: 9,
    style: { kind: "hall", bays: 4, ridge: "z", cladding: "white", roof: "blue" },
  },
  {
    id: "utility",
    name: "Utility Building",
    position: [123, -10],
    size: [46, 10],
    height: 5,
    style: { kind: "hall", bays: 1, ridge: "x", cladding: "blue", roof: "lightBlue" },
  },
  {
    id: "boiler-house",
    name: "Boiler House",
    position: [173.5, 40],
    size: [11, 18],
    height: 5,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "lightBlue" },
  },
  {
    id: "chemical-store",
    name: "Chemical Store",
    position: [10.4, 98],
    size: [17, 38],
    height: 6.5,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "blue" },
  },
  {
    id: "warehouse-a",
    name: "Finished Goods A",
    position: [40, 106],
    size: [24, 54],
    height: 9,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "blue" },
  },
  {
    id: "warehouse-b",
    name: "Finished Goods B",
    position: [71.5, 106],
    size: [25, 54],
    height: 9,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "blue" },
  },
  {
    id: "packing",
    name: "Packing & Shipping",
    position: [100.5, 108],
    size: [15, 58],
    height: 9,
    style: { kind: "hall", bays: 1, ridge: "z", cladding: "blue", roof: "blue", frontOffice: 8 },
  },
  {
    id: "canteen",
    name: "Canteen",
    position: [136, 91],
    size: [40, 22],
    height: 5.5,
    style: { kind: "hall", bays: 1, ridge: "x", cladding: "white", roof: "lightBlue", glazed: true },
  },
  {
    id: "main-office",
    name: "Main Office",
    position: [135, 124],
    size: [38, 21],
    height: 11,
    style: { kind: "office", storeys: 3, roof: "hip" },
  },
  {
    id: "security-post",
    name: "Security Office",
    position: [169, 134],
    size: [12, 12],
    height: 3.8,
    style: { kind: "office", storeys: 1, roof: "hip" },
  },
  {
    id: "gate-post",
    name: "Gate Post",
    position: [80, 152.2],
    size: [5, 4],
    height: 3,
    style: { kind: "kiosk" },
  },
];

// Rise of a pitched roof over one bay of the given width.
export function gableRise(bayWidth: number): number {
  return Math.min(bayWidth * 0.2, 4.2);
}

// Height of the highest point of the building, used to keep the camera out.
export function totalHeight(building: BuildingData): number {
  const { style, size, height } = building;
  if (style.kind === "hall") {
    const span = style.ridge === "z" ? size[0] : size[1];
    return height + gableRise(span / style.bays) + 1.2;
  }
  if (style.kind === "office") return height + (style.roof === "hip" ? 3.6 : 0.8);
  return height + 0.5;
}
