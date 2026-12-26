import { evaluateArea } from "./area";
import type { FaceInput } from "./method";

export type TankDimensions = { length: string; width: string; height: string };

export const EMPTY_TANK_DIMENSIONS: TankDimensions = { length: "", width: "", height: "" };

export function parseDimension(text: string): number {
  const value = text.trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return NaN;
  const result = Number(value);
  return Number.isFinite(result) && result > 0 ? result : NaN;
}

export type DimensionResult =
  | { valid: true; length: number; width: number; height: number; side: number; end: number; horizontal: number }
  | { valid: false; error: string };

export function calculateTankAreas(dimensions: TankDimensions): DimensionResult {
  const length = parseDimension(dimensions.length);
  const width = parseDimension(dimensions.width);
  const height = parseDimension(dimensions.height);
  if (![length, width, height].every(Number.isFinite)) {
    return { valid: false, error: "Enter a length, width, and height greater than zero to fill the surface areas automatically." };
  }
  const areas = [length * height, width * height, length * width].map((area) => evaluateArea(String(area)));
  if (areas.some((area) => area.error !== undefined)) {
    return { valid: false, error: "The calculated surface areas are too large. Enter smaller tank dimensions." };
  }
  return {
    valid: true, length, width, height,
    side: areas[0].value!, end: areas[1].value!, horizontal: areas[2].value!,
  };
}

export function dimensionArea(id: string, result: Extract<DimensionResult, { valid: true }>): number | undefined {
  switch (id) {
    case "l": case "r": case "s": case "c": return result.side;
    case "f": case "a": return result.end;
    case "d": case "b": return result.horizontal;
    default: return undefined;
  }
}

export function applyTankAreas(faces: FaceInput[], result: Extract<DimensionResult, { valid: true }>): FaceInput[] {
  return faces.map((face) => {
    const area = dimensionArea(face.id, result);
    return area === undefined ? face : { ...face, area };
  });
}
