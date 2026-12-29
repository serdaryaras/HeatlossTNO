import { CARGOS, type AllCargoSettings, type CargoSettings } from "./calc/comparison";
import type { CargoId } from "./calc/charts";
import type { CoilInput, FaceInput, ViscPoint } from "./calc/method";
import type { BoilerInput } from "./calc/steam";
import type { TankDimensions } from "./calc/tank-dimensions";
import { PRESETS } from "./presets";

export const PROJECT_FORMAT = "heatloss-project";
export const PROJECT_VERSION = 1;
export const PROJECT_FILE_NAME = "heat-loss-project.json";
const MAX_PROJECT_BYTES = 1_000_000;

export type ProjectFile = {
  format: typeof PROJECT_FORMAT;
  version: typeof PROJECT_VERSION;
  presetId: string;
  projectName: string;
  includeCoil: boolean;
  coilGap: string;
  dimensions: TankDimensions;
  faces: FaceInput[];
  coil: CoilInput;
  boiler: BoilerInput;
  capacityOverride: string;
  settings: AllCargoSettings;
};

const FACE_KINDS = new Set(["wall", "deck", "bottom"]);
const BOUNDARIES = new Set(["air", "wetted", "unheated", "ballast", "heated-same", "heated-other"]);
const FRAMES = new Set(["none", "inside", "outside"]);
const BALLAST = new Set(["filled", "empty"]);
const ORIENTATIONS = new Set(["vertical", "horizontal"]);
const MEDIA = new Set(["steam", "oil", "external"]);
const LAYOUTS = new Set(["horizontal", "vertical", "mixed"]);
const ALPHA_MODES = new Set(["steam", "oil", "manual"]);

function fail(message: string): never {
  throw new Error(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown, label: string): string {
  if (typeof value !== "string") fail(`${label} must be text.`);
  return value;
}

function asBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") fail(`${label} must be true or false.`);
  return value;
}

function asFinite(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(`${label} must be a number.`);
  return value;
}

// The form can hold an incomplete numeric entry as NaN. JSON cannot store NaN, so the
// saved file uses null and opening the file restores NaN.
function asFiniteOrBlank(value: unknown, label: string): number {
  if (value === null) return NaN;
  return asFinite(value, label);
}


function asEnum<T extends string>(value: unknown, allowed: Set<string>, label: string): T {
  if (typeof value !== "string" || !allowed.has(value)) fail(`${label} is not a supported selection.`);
  return value as T;
}

function readViscosity(value: unknown, cargo: string): ViscPoint[] {
  if (!Array.isArray(value) || value.length === 0) fail(`${cargo}: viscosity points are missing.`);
  if (value.length > 50) fail(`${cargo}: too many viscosity points.`);
  return value.map((row, index) => {
    if (!isRecord(row)) fail(`${cargo}: viscosity point ${index + 1} is invalid.`);
    return { t: asFiniteOrBlank(row.t, `${cargo} viscosity temperature`), cS: asFiniteOrBlank(row.cS, `${cargo} viscosity`) };
  });
}

function readCargo(value: unknown, cargo: CargoId): CargoSettings {
  if (!isRecord(value)) fail(`Cargo settings for ${cargo} are missing.`);
  return {
    tc: asString(value.tc, `${cargo} unloading temperature`),
    voyageTc: asString(value.voyageTc, `${cargo} voyage temperature`),
    lambda: asString(value.lambda, `${cargo} thermal conductivity`),
    viscosity: readViscosity(value.viscosity, cargo),
    mass: asString(value.mass, `${cargo} mass`),
    specificHeat: asString(value.specificHeat, `${cargo} specific heat`),
  };
}

function readFace(value: unknown, index: number): FaceInput {
  if (!isRecord(value)) fail(`Surface ${index + 1} is invalid.`);
  const face: FaceInput = {
    id: asString(value.id, `Surface ${index + 1} id`),
    name: asString(value.name, `Surface ${index + 1} name`),
    kind: asEnum<FaceInput["kind"]>(value.kind, FACE_KINDS, `Surface ${index + 1} type`),
    area: asFiniteOrBlank(value.area, `Surface ${index + 1} area`),
    boundary: asEnum<FaceInput["boundary"]>(value.boundary, BOUNDARIES, `Surface ${index + 1} boundary`),
    ambient: asFiniteOrBlank(value.ambient, `Surface ${index + 1} outside temperature`),
    frames: asEnum<FaceInput["frames"]>(value.frames, FRAMES, `Surface ${index + 1} frames`),
    spacing: asFiniteOrBlank(value.spacing, `Surface ${index + 1} frame spacing`),
    thicknessMm: asFiniteOrBlank(value.thicknessMm, `Surface ${index + 1} frame thickness`),
  };
  if (value.ballastState !== undefined) face.ballastState = asEnum<"filled" | "empty">(value.ballastState, BALLAST, `Surface ${index + 1} ballast condition`);
  if (value.frameOrientation !== undefined) face.frameOrientation = asEnum<"vertical" | "horizontal">(value.frameOrientation, ORIENTATIONS, `Surface ${index + 1} frame orientation`);
  if (face.boundary === "ballast" && face.ballastState === undefined) face.ballastState = "filled";
  return face;
}

function readCoil(value: unknown): CoilInput {
  if (!isRecord(value)) fail("Heating coil inputs are missing.");
  const manualK = value.manualK === null || value.manualK === undefined ? null : asFiniteOrBlank(value.manualK, "Heating coil k");
  return {
    medium: asEnum<CoilInput["medium"]>(value.medium, MEDIA, "Heating medium"),
    layout: asEnum<CoilInput["layout"]>(value.layout, LAYOUTS, "Coil layout"),
    horizontalFraction: asFiniteOrBlank(value.horizontalFraction, "Horizontal fraction"),
    diMm: asFiniteOrBlank(value.diMm, "Coil inner diameter"),
    duMm: asFiniteOrBlank(value.duMm, "Coil outer diameter"),
    applyDiameter: asBoolean(value.applyDiameter, "Diameter correction"),
    steamTw: asFiniteOrBlank(value.steamTw, "Heating medium temperature"),
    oilT1: asFiniteOrBlank(value.oilT1, "Oil inlet temperature"),
    oilW: asFiniteOrBlank(value.oilW, "Oil velocity"),
    oilDiForExternal: asBoolean(value.oilDiForExternal, "External oil diameter option"),
    externalAlpha1Mode: asEnum<CoilInput["externalAlpha1Mode"]>(value.externalAlpha1Mode, ALPHA_MODES, "Angle-bar heating medium"),
    externalAlpha1: asFiniteOrBlank(value.externalAlpha1, "Angle-bar α1"),
    spacingM: asFiniteOrBlank(value.spacingM, "Angle-bar spacing"),
    wallLength: asFiniteOrBlank(value.wallLength, "Wall length"),
    manualK: manualK !== null && !Number.isFinite(manualK) ? Number.NaN : manualK,
  };
}

function readDimensions(value: unknown): TankDimensions {
  if (!isRecord(value)) fail("Tank dimensions are missing.");
  return {
    length: asString(value.length, "Tank length"),
    width: asString(value.width, "Tank width"),
    height: asString(value.height, "Tank height"),
  };
}

function readBoiler(value: unknown): BoilerInput {
  if (!isRecord(value)) fail("Boiler inputs are missing.");
  return {
    flowKgH: asString(value.flowKgH, "Boiler steam flow"),
    pressureBar: asString(value.pressureBar, "Boiler pressure"),
    temperatureC: asString(value.temperatureC, "Boiler steam temperature"),
  };
}

export function buildProject(input: Omit<ProjectFile, "format" | "version">): ProjectFile {
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    ...input,
    faces: input.faces.map((face) => ({ ...face })),
    coil: { ...input.coil },
    boiler: { ...input.boiler },
    dimensions: { ...input.dimensions },
    settings: Object.fromEntries(CARGOS.map((id) => [id, {
      ...input.settings[id],
      viscosity: input.settings[id].viscosity.map((row) => ({ ...row })),
    }])) as AllCargoSettings,
  };
}

export function parseProject(text: string): ProjectFile {
  if (text.length > MAX_PROJECT_BYTES) fail("The project file is too large.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    fail("The project file is not valid JSON.");
  }
  if (!isRecord(data)) fail("The project file is not a Heat Loss project.");
  if (data.format !== PROJECT_FORMAT) fail("The project file is not a Heat Loss project.");
  if (data.version !== PROJECT_VERSION) fail("This project file version is not supported.");
  const presetId = asString(data.presetId, "Example selection");
  const preset = PRESETS.find((item) => item.id === presetId);
  if (!preset) fail("The project file refers to an unknown tank example.");
  if (!Array.isArray(data.faces) || data.faces.length !== preset.faces.length) fail("The project file does not contain the tank surfaces for this example.");
  const faces = data.faces.map(readFace);
  const ids = new Set(faces.map((face) => face.id));
  if (ids.size !== faces.length || preset.faces.some((face) => !ids.has(face.id))) fail("The project file surfaces do not match this tank example.");
  if (!isRecord(data.settings)) fail("Cargo settings are missing.");
  const cargoSettings = data.settings;
  const settings = Object.fromEntries(CARGOS.map((id) => [id, readCargo(cargoSettings[id], id)])) as AllCargoSettings;
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    presetId,
    projectName: data.projectName === undefined ? "" : asString(data.projectName, "Project name"),
    includeCoil: asBoolean(data.includeCoil, "Heating coil selection"),
    coilGap: asString(data.coilGap, "Coil-to-bottom distance"),
    dimensions: readDimensions(data.dimensions),
    faces,
    coil: readCoil(data.coil),
    boiler: readBoiler(data.boiler),
    capacityOverride: asString(data.capacityOverride, "Boiler capacity override"),
    settings,
  };
}

export function downloadProject(project: ProjectFile) {
  const blob = new Blob([`${JSON.stringify(project, (_key, value) => typeof value === "number" && !Number.isFinite(value) ? null : value, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = PROJECT_FILE_NAME;
  link.click();
  URL.revokeObjectURL(url);
}

export function facesMatchExceptName(a: FaceInput | undefined, b: FaceInput | undefined): boolean {
  if (!a || !b) return false;
  return a.kind === b.kind && Object.is(a.area, b.area) && a.boundary === b.boundary && a.ballastState === b.ballastState
    && Object.is(a.ambient, b.ambient) && a.frames === b.frames && a.frameOrientation === b.frameOrientation
    && Object.is(a.spacing, b.spacing) && Object.is(a.thicknessMm, b.thicknessMm);
}
