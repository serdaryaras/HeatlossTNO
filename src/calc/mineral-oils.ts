export type MineralOilId = "crude-oil" | "hfo";

export function isMineralOil(id: string): id is MineralOilId {
  return id === "crude-oil" || id === "hfo";
}

const LB_FT3 = 0.45359237 / 0.3048 ** 3;
// 1 BTU in / (h ft² °F) = 0.1442279 W/(m K); 1 kcal/(h m °C) = 1.163 W/(m K).
const CONDUCTIVITY = 0.1442278645 / 1.163;
const fToC = (f: number) => (f - 32) / 1.8;

export type MineralOil = {
  density: number;
  specificHeat: number;
  conductivity: number;
  expansion: number;
  viscosity: { t: number; cS: number }[];
  referenceTemperature: number;
  source: string;
  sourceLabel: string;
};

function oil(
  id: MineralOilId,
  densityLb: number,
  specificHeat: number,
  conductivity: number,
  viscosityCp: [number, number][],
  referenceTemperature: number,
  source: string,
  sourceLabel: string,
): MineralOil {
  const density = densityLb * LB_FT3;
  // API MPMS Chapter 11.1, metric coefficients.
  const expansion = id === "crude-oil" ? 613.9723 / density ** 2 : 186.9696 / density ** 2 + 0.4862 / density;
  return {
    density,
    specificHeat,
    conductivity: conductivity * CONDUCTIVITY,
    expansion,
    viscosity: viscosityCp.map(([f, cp]) => ({ t: fToC(f), cS: cp / (density / 1000) })),
    referenceTemperature,
    source,
    sourceLabel,
  };
}

export const MINERAL_OILS: Record<MineralOilId, MineralOil> = {
  "crude-oil": oil(
    "crude-oil", 43.7, 0.465, 0.915,
    [[50, 9.343], [52, 8.841], [54, 8.370], [56, 7.927], [58, 7.511], [60, 7.119], [62, 6.751], [64, 6.404], [66, 6.078], [68, 5.770], [70, 5.481], [72, 5.207], [74, 4.950], [76, 4.707], [78, 4.477], [80, 4.260], [82, 4.056], [84, 3.862]],
    fToC(60), "https://cameochemicals.noaa.gov/chris/OIL.pdf", "NOAA CAMEO Chemicals: crude oil",
  ),
  hfo: oil(
    "hfo", 60.3, 0.485, 0.846,
    [[100, 493.5]],
    fToC(100), "https://cameochemicals.noaa.gov/chris/OSX.pdf", "NOAA CAMEO Chemicals: fuel oil No. 6",
  ),
};

export const OIL_SOURCES = {
  tno: "https://publications.tno.nl/publication/34610183/ZHcXu6/heeden-1966-theoretical.pdf",
  api: "https://help.kelton.co.uk/c251-api-density-referral-2004/",
  hfoTemperature: "https://pame.is/images/03_Projects/AMSA/Heavy_Fuel_in_the_Arctic/Final_report_HFO_hazards_engines_and_fuels.pdf",
  crudeTemperature: "https://www.energyinst.org/?a=1839862",
};

export type MineralContext = {
  tc: number;
  viscosity: { t: number; cS: number }[];
  conductivity: number | null;
  diameterMm: number;
  verticalLength: number;
};

function interpolate(points: { t: number; cS: number }[], t: number, logarithmic: boolean): number {
  const rows = [...points].sort((a, b) => a.t - b.t);
  if (t <= rows[0].t) return rows[0].cS;
  if (t >= rows[rows.length - 1].t) return rows[rows.length - 1].cS;
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i], b = rows[i + 1];
    if (t >= a.t && t <= b.t) {
      const f = (t - a.t) / (b.t - a.t);
      return logarithmic ? Math.exp(Math.log(a.cS) + f * (Math.log(b.cS) - Math.log(a.cS))) : a.cS + f * (b.cS - a.cS);
    }
  }
  return rows[rows.length - 1].cS;
}

export function mineralViscosity(id: MineralOilId, t: number, entered: { t: number; cS: number }[] = []): number {
  const valid = entered.filter((p) => Number.isFinite(p.t) && Number.isFinite(p.cS) && p.cS > 0);
  return valid.length ? interpolate(valid, t, false) : interpolate(MINERAL_OILS[id].viscosity, t, true);
}

// TNO Report 86 M (1966), equations (1)–(4), printed pp. 8–9.
export function mineralAlpha(id: MineralOilId, figure: 1 | 2 | 3, tw: number, context: MineralContext): number {
  const p = MINERAL_OILS[id];
  const delta = Math.abs(context.tc - tw);
  if (delta === 0) return 0;
  const temperature = figure === 1 ? (context.tc + tw) / 2 : tw;
  const nu = mineralViscosity(id, temperature, context.viscosity) * 1e-6;
  const lambda = context.conductivity ?? p.conductivity;
  const pr = 3600 * nu * p.density * p.specificHeat * lambda ** -1;
  const length = figure === 1 ? 1 : figure === 2 ? context.diameterMm / 1000 : context.verticalLength;
  if (!Number.isFinite(length) || length <= 0) {
    throw new Error(figure === 2 ? "Enter a coil outer diameter greater than zero." : "Enter a wall length greater than zero for vertical heating coils.");
  }
  const rayleigh = 9.81 * p.expansion * delta * length ** 3 / nu ** 2 * pr;
  const turbulent = lambda / length * 0.129 * Math.cbrt(rayleigh);
  if (figure === 1) return turbulent;
  if (rayleigh >= 1e9) return turbulent;
  return lambda / length * (figure === 2 ? 0.40 : 0.632) * Math.pow(rayleigh, 0.25);
}

export function defaultMineralViscosity(id: MineralOilId): number {
  return mineralViscosity(id, MINERAL_OILS[id].referenceTemperature);
}
