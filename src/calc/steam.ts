// Saturation properties of water from IAPWS-IF97, absolute pressure.
// NIST Chemistry WebBook (IAPWS-95) gives the same states within 0.1 °C and 0.3 kJ/kg:
// 13 bar, 191.61 °C, hf 814.76 kJ/kg, hg 2786.49 kJ/kg;
// 7 bar, 164.95 °C, hf 697.14 kJ/kg, hg 2762.75 kJ/kg.
// Reference: saturated liquid at the triple point.

import { num } from "./comparison";
import { KCAL_H_TO_W } from "./charts";

export const KJ_PER_KCAL = 4.1868;

export const DEFAULT_BOILER = {
  flowKgH: "3000",
  pressureBar: "13",
  temperatureC: "165",
};

export type BoilerInput = {
  flowKgH: string;
  pressureBar: string;
  temperatureC: string;
};

type SaturationPoint = { p: number; t: number; hf: number; hg: number };

// p bar absolute, t °C, hf and hg kJ/kg.
const SATURATION: SaturationPoint[] = [
  { p: 1, t: 99.61, hf: 417.44, hg: 2674.95 },
  { p: 1.5, t: 111.35, hf: 467.08, hg: 2693.11 },
  { p: 2, t: 120.21, hf: 504.68, hg: 2706.24 },
  { p: 2.5, t: 127.41, hf: 535.35, hg: 2716.50 },
  { p: 3, t: 133.53, hf: 561.46, hg: 2724.89 },
  { p: 3.5, t: 138.86, hf: 584.31, hg: 2731.97 },
  { p: 4, t: 143.61, hf: 604.72, hg: 2738.06 },
  { p: 4.5, t: 147.91, hf: 623.22, hg: 2743.39 },
  { p: 5, t: 151.84, hf: 640.19, hg: 2748.11 },
  { p: 6, t: 158.83, hf: 670.50, hg: 2756.14 },
  { p: 7, t: 164.95, hf: 697.14, hg: 2762.75 },
  { p: 8, t: 170.41, hf: 721.02, hg: 2768.30 },
  { p: 9, t: 175.36, hf: 742.72, hg: 2773.04 },
  { p: 10, t: 179.89, hf: 762.68, hg: 2777.12 },
  { p: 11, t: 184.07, hf: 781.20, hg: 2780.67 },
  { p: 12, t: 187.96, hf: 798.50, hg: 2783.77 },
  { p: 13, t: 191.61, hf: 814.76, hg: 2786.49 },
  { p: 14, t: 195.05, hf: 830.13, hg: 2788.89 },
  { p: 15, t: 198.30, hf: 844.72, hg: 2791.01 },
  { p: 16, t: 201.38, hf: 858.61, hg: 2792.88 },
  { p: 18, t: 207.12, hf: 884.61, hg: 2795.99 },
  { p: 20, t: 212.38, hf: 908.62, hg: 2798.38 },
  { p: 22, t: 217.26, hf: 930.98, hg: 2800.20 },
  { p: 24, t: 221.80, hf: 951.95, hg: 2801.54 },
  { p: 26, t: 226.05, hf: 971.74, hg: 2802.45 },
  { p: 28, t: 230.06, hf: 990.50, hg: 2803.02 },
  { p: 30, t: 233.86, hf: 1008.37, hg: 2803.26 },
  { p: 32, t: 237.46, hf: 1025.45, hg: 2803.24 },
  { p: 34, t: 240.90, hf: 1041.83, hg: 2802.96 },
  { p: 36, t: 244.19, hf: 1057.57, hg: 2802.47 },
  { p: 38, t: 247.33, hf: 1072.76, hg: 2801.78 },
  { p: 40, t: 250.36, hf: 1087.43, hg: 2800.90 },
];

export const STEAM_PRESSURE_RANGE = { min: SATURATION[0].p, max: SATURATION[SATURATION.length - 1].p };

function lerp(a: number, b: number, f: number) {
  return a + (b - a) * f;
}

export function saturationAt(pressureBar: number): SaturationPoint {
  if (!(pressureBar >= STEAM_PRESSURE_RANGE.min && pressureBar <= STEAM_PRESSURE_RANGE.max)) {
    throw new Error(`Enter a boiler pressure from ${STEAM_PRESSURE_RANGE.min} to ${STEAM_PRESSURE_RANGE.max} bar absolute.`);
  }
  const exact = SATURATION.find((row) => row.p === pressureBar);
  if (exact) return exact;
  const index = SATURATION.findIndex((row) => row.p > pressureBar);
  const low = SATURATION[index - 1];
  const high = SATURATION[index];
  const f = (pressureBar - low.p) / (high.p - low.p);
  return {
    p: pressureBar,
    t: lerp(low.t, high.t, f),
    hf: lerp(low.hf, high.hf, f),
    hg: lerp(low.hg, high.hg, f),
  };
}

export type BoilerResult = {
  flowKgH: number;
  pressureBar: number;
  temperatureC: number;
  saturationC: number;
  belowSaturation: boolean;
  state: "compressed-liquid" | "saturated" | "superheated";
  latentHeatKjKg: number;
  heatKcalH: number;
  assumption: string;
};

function parsePositive(value: string, label: string) {
  const n = num(String(value));
  if (!Number.isFinite(n) || n <= 0) throw new Error(`Enter a valid ${label}.`);
  return n;
}

export function boilerHeat(input: BoilerInput): BoilerResult {
  const flowKgH = parsePositive(input.flowKgH, "boiler steam flow in kg/h");
  const pressureBar = parsePositive(input.pressureBar, "boiler pressure in bar absolute");
  const temperatureC = num(String(input.temperatureC));
  if (!Number.isFinite(temperatureC)) throw new Error("Enter a valid boiler steam temperature in °C.");
  const sat = saturationAt(pressureBar);
  const belowSaturation = temperatureC < sat.t - 0.05;
  const superheated = temperatureC > sat.t + 0.05;
  // A steam boiler rated at this pressure cannot supply steam below the saturation
  // temperature. When the entered temperature is lower, the heat output uses dry
  // saturated steam at the entered pressure. The entered temperature is kept and reported.
  const latentHeatKjKg = sat.hg - sat.hf;
  let steamEnthalpy = sat.hg;
  if (superheated) {
    // Modest superheat: about 2.3 kJ/kg·K above dry saturated steam at this pressure.
    steamEnthalpy = sat.hg + 2.3 * (temperatureC - sat.t);
  }
  const deliveredKjKg = steamEnthalpy - sat.hf;
  const heatKcalH = flowKgH * deliveredKjKg / KJ_PER_KCAL;
  const state = belowSaturation ? "compressed-liquid" : superheated ? "superheated" : "saturated";
  const assumption = belowSaturation
    ? `At ${fmt(pressureBar, 2)} bar absolute the saturation temperature is ${fmt(sat.t, 2)} °C. The entered temperature ${fmt(temperatureC, 1)} °C is below saturation, so water at that pressure and temperature is compressed liquid, not steam. Boiler heat output uses dry saturated steam at ${fmt(pressureBar, 2)} bar absolute. The steam is assumed to condense completely, with condensate leaving as saturated liquid at the same pressure. Heat output is the steam flow times the latent heat ${fmt(latentHeatKjKg, 2)} kJ/kg. Pressure is treated as absolute: 13 bar absolute saturates near 191.6 °C. 1 kcal = 4.1868 kJ.`
    : superheated
      ? `At ${fmt(pressureBar, 2)} bar absolute the saturation temperature is ${fmt(sat.t, 2)} °C. The entered temperature ${fmt(temperatureC, 1)} °C is above saturation, so the steam is superheated. Heat output uses the saturated-steam enthalpy plus 2.3 kJ/kg·K of superheat, minus the saturated-liquid enthalpy. Condensate is assumed to leave as saturated liquid at the boiler pressure. 1 kcal = 4.1868 kJ.`
      : `At ${fmt(pressureBar, 2)} bar absolute the entered temperature matches the saturation temperature of ${fmt(sat.t, 2)} °C. Heat output uses dry saturated steam. The steam is assumed to condense completely, with condensate leaving as saturated liquid. 1 kcal = 4.1868 kJ.`;
  return {
    flowKgH,
    pressureBar,
    temperatureC,
    saturationC: sat.t,
    belowSaturation,
    state,
    latentHeatKjKg: deliveredKjKg,
    heatKcalH,
    assumption,
  };
}

function fmt(value: number, digits: number) {
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// An entered capacity in kW replaces the calculated boiler output. Clearing it restores the calculation.
export function resolveBoilerCapacity(calculatedKcalH: number | null, overrideKw: string) {
  const text = overrideKw.trim();
  if (!text) return { heatKcalH: calculatedKcalH, overridden: false, error: "" };
  const kw = num(text);
  if (!(kw > 0)) {
    return { heatKcalH: null, overridden: true, error: "Enter a boiler capacity greater than 0 kW, or use the calculated capacity." };
  }
  return { heatKcalH: kw * 1000 / KCAL_H_TO_W, overridden: true, error: "" };
}
