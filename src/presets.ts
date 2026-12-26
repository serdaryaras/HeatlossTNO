import type { CargoId } from "./calc/charts";
import type { CoilInput, FaceInput, ViscPoint } from "./calc/method";

export type Preset = {
  id: string;
  title: string;
  cargo: CargoId;
  tc: number;
  voyageTc: number;
  lambda: string;
  coilToBottomMm: string;
  viscosity: ViscPoint[];
  faces: FaceInput[];
  coil: CoilInput;
  printed: string;
};

const face = (partial: Partial<FaceInput> & Pick<FaceInput, "id" | "name" | "kind" | "area" | "boundary" | "ambient">): FaceInput => ({
  frames: "none",
  frameMode: "average",
  spacing: 0.8,
  thicknessMm: 10,
  waterAlpha: 500,
  wettedTw: "ts",
  ...partial,
});

export const PRESETS: Preset[] = [
  {
    id: "palm",
    title: "8.1 Insulated deep tank, palm oil",
    cargo: "palm-oil",
    tc: 50,
    voyageTc: 35,
    lambda: "",
    coilToBottomMm: "",
    viscosity: [],
    faces: [
      face({ id: "l", name: "Left bulkhead", kind: "wall", area: 44, boundary: "air", ambient: 10, frames: "outside" }),
      face({ id: "r", name: "Right bulkhead", kind: "wall", area: 44, boundary: "air", ambient: 10, frames: "outside" }),
      face({ id: "f", name: "Front bulkhead", kind: "wall", area: 24, boundary: "air", ambient: 30, frames: "outside" }),
      face({ id: "a", name: "Rear bulkhead", kind: "wall", area: 24, boundary: "air", ambient: 30, frames: "outside" }),
      face({ id: "d", name: "Tank deck", kind: "deck", area: 66, boundary: "air", ambient: 10, frames: "outside" }),
      face({ id: "b", name: "Bottom", kind: "bottom", area: 66, boundary: "air", ambient: 10, frames: "outside" }),
    ],
    coil: {
      medium: "steam",
      layout: "horizontal",
      horizontalFraction: 1,
      diMm: 50,
      duMm: 57,
      applyDiameter: false,
      steamTw: 120,
      oilT1: 150,
      oilW: 1.5,
      oilDiForExternal: false,
      externalAlpha1Mode: "steam",
      externalAlpha1: 10000,
      spacingM: 0.5,
      wallLength: 11,
      manualK: null,
    },
    printed: "Report result: Qtot = 64,000 kcal/h, steam coil L = 38 m. Table III (p. 19) lists k = 5.9 for the bottom. The values αi = 11.7 and αuc = 8.45 in the same row give k = 4.91, which agrees with the bottom heat loss of 12,900 kcal/h in the table.",
  },
  {
    id: "glycerol",
    title: "8.5 Wetted wall, glycerol",
    cargo: "glycerol",
    tc: 40,
    voyageTc: 25,
    lambda: "0.252",
    coilToBottomMm: "35",
    viscosity: [],
    faces: [
      face({ id: "s", name: "Side shell", kind: "wall", area: 44, boundary: "wetted", ambient: 0, frames: "inside" }),
      face({ id: "c", name: "Centre bulkhead", kind: "wall", area: 44, boundary: "air", ambient: 10, frames: "outside" }),
      face({ id: "f", name: "Front bulkhead", kind: "wall", area: 24, boundary: "unheated", ambient: 10, frames: "outside" }),
      face({ id: "a", name: "Rear bulkhead", kind: "wall", area: 24, boundary: "unheated", ambient: 10, frames: "inside" }),
      face({ id: "d", name: "Tank deck", kind: "deck", area: 66, boundary: "air", ambient: 10, frames: "inside" }),
      face({ id: "b", name: "Bottom", kind: "bottom", area: 66, boundary: "water", ambient: 5, frames: "outside", waterAlpha: 500 }),
    ],
    coil: {
      medium: "steam",
      layout: "mixed",
      horizontalFraction: 0.5,
      diMm: 50,
      duMm: 57,
      applyDiameter: false,
      steamTw: 120,
      oilT1: 150,
      oilW: 1.5,
      oilDiForExternal: false,
      externalAlpha1Mode: "steam",
      externalAlpha1: 10000,
      spacingM: 0.5,
      wallLength: 11,
      manualK: null,
    },
    printed: "Report result: Qtot = 164,300 kcal/h, steam coil L = 45.3 m. In this example, the glycerol viscosity is above 1000 cS; λ = 0.252 kcal/m h °C and the coil-to-bottom distance is 35 mm.",
  },
  {
    id: "wing",
    title: "10 Wing tank, tallow",
    cargo: "tallow",
    tc: 55,
    voyageTc: 45,
    lambda: "",
    coilToBottomMm: "",
    viscosity: [],
    faces: [
      face({ id: "s", name: "Starboard wall", kind: "wall", area: 187, boundary: "air", ambient: 10, frames: "outside" }),
      face({ id: "f", name: "Front bulkhead", kind: "wall", area: 146, boundary: "heated-other", ambient: 30 }),
      face({ id: "a", name: "Rear bulkhead", kind: "wall", area: 146, boundary: "heated-other", ambient: 45 }),
      face({ id: "c", name: "Centre tank", kind: "wall", area: 187, boundary: "heated-same", ambient: 55 }),
      face({ id: "d", name: "Tank deck", kind: "deck", area: 97, boundary: "air", ambient: -10, frames: "inside", spacing: 0.76, frameMode: "average" }),
      face({ id: "b", name: "Bottom", kind: "bottom", area: 97, boundary: "wetted", ambient: 0, frames: "inside", spacing: 0.76, frameMode: "exact", thicknessMm: 10 }),
    ],
    coil: {
      medium: "steam",
      layout: "mixed",
      horizontalFraction: 0.5,
      diMm: 50,
      duMm: 57,
      applyDiameter: false,
      steamTw: 120,
      oilT1: 150,
      oilW: 1.5,
      oilDiForExternal: false,
      externalAlpha1Mode: "steam",
      externalAlpha1: 10000,
      spacingM: 0.5,
      wallLength: 12.8,
      manualK: null,
    },
    printed: "Wing-tank example from the report: front tank 30 °C, rear tank 45 °C. The report gives a total heat loss of 432,900 kcal/h. This example follows the text on page 23 of the report. Table VIII on page 22 lists the temperature differences for the front and rear bulkheads in reverse order.",
  },
  {
    id: "external",
    title: "8.4 External angle bars, steam",
    cargo: "palm-oil",
    tc: 50,
    voyageTc: 35,
    lambda: "",
    coilToBottomMm: "",
    viscosity: [],
    faces: [
      face({ id: "l", name: "Left bulkhead", kind: "wall", area: 44, boundary: "air", ambient: 10, frames: "outside" }),
      face({ id: "r", name: "Right bulkhead", kind: "wall", area: 44, boundary: "air", ambient: 10, frames: "outside" }),
      face({ id: "f", name: "Front bulkhead", kind: "wall", area: 24, boundary: "air", ambient: 30, frames: "outside" }),
      face({ id: "a", name: "Rear bulkhead", kind: "wall", area: 24, boundary: "air", ambient: 30, frames: "outside" }),
      face({ id: "d", name: "Tank deck", kind: "deck", area: 66, boundary: "air", ambient: 10, frames: "outside" }),
      face({ id: "b", name: "Bottom", kind: "bottom", area: 66, boundary: "air", ambient: 10, frames: "outside" }),
    ],
    coil: {
      medium: "external",
      layout: "horizontal",
      horizontalFraction: 1,
      diMm: 50,
      duMm: 57,
      applyDiameter: false,
      steamTw: 120,
      oilT1: 150,
      oilW: 1.5,
      oilDiForExternal: false,
      externalAlpha1Mode: "steam",
      externalAlpha1: 10000,
      spacingM: 0.5,
      wallLength: 11,
      manualK: null,
    },
    printed: "Report result: α1 = 10,000, α2 = 135, s = 0.5 m, k = 56 kcal/m² h °C. Heated area 16.4 m², total angle-bar length 33 m.",
  },
];
