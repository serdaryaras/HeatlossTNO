import { jsPDF } from "jspdf";
import { autoTable, type CellHookData, type UserOptions } from "jspdf-autotable";
import logoUrl from "./assets/arti-engineering-logo.jpg";
import { CARGO_LABEL, KCAL_H_TO_W, type CargoId } from "./calc/charts";
import { massInKg, num, type AllCargoSettings, type Comparison } from "./calc/comparison";
import { boundaryLabel, formatHeatingTime, heatingUp, TABLE_I_VISCOSITY, type CoilInput } from "./calc/method";
import { isMineralOil, MINERAL_OILS, mineralProperties, mineralViscosity } from "./calc/mineral-oils";
import { defaultTnoConductivity, TNO_CONDUCTIVITY, TNO_CONDUCTIVITY_CARGOS } from "./calc/conductivity";
import { SPECIFIC_HEAT, resolveSpecificHeat } from "./calc/specific-heat";
import { applyTankAreas, calculateTankAreas, type TankDimensions } from "./calc/tank-dimensions";
import { boilerHeat, resolveBoilerCapacity, type BoilerInput } from "./calc/steam";

export type ReportData = {
  comparison: Comparison;
  coil: CoilInput;
  settings: AllCargoSettings;
  coilGap: string;
  dimensions?: TankDimensions;
  boiler: BoilerInput;
  capacityOverride: string;
  projectName?: string;
};

const MARGIN = 12;
const NAVY: [number, number, number] = [30, 58, 76];
const HIGHLIGHT: [number, number, number] = [255, 232, 179];

function fmt(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function input(value: string | number): string {
  if (typeof value === "number") return Number.isFinite(value) ? value.toLocaleString("en-US", { maximumFractionDigits: 3 }) : "Invalid";
  return value.trim() || "—";
}

function cargoName(id: CargoId): string {
  return CARGO_LABEL[id] + (isMineralOil(id) ? " (approximate)" : "");
}

async function dataUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("A report resource could not be loaded.");
  const blob = await response.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("A report resource could not be read."));
    reader.readAsDataURL(blob);
  });
}

async function imageSize(url: string): Promise<{ width: number; height: number }> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return { width: img.naturalWidth, height: img.naturalHeight };
}

function maxOf(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (!valid.length) return null;
  const max = Math.max(...valid);
  return max > 0 ? max : null;
}

function isMax(value: number | null, max: number | null): boolean {
  return value !== null && max !== null && Math.abs(value - max) <= 1e-8 * Math.max(1, Math.abs(max));
}

export async function downloadPdfReport(data: ReportData): Promise<void> {
  const { comparison, coil, settings, coilGap, boiler, capacityOverride } = data;
  let boilerResult: ReturnType<typeof boilerHeat> | null = null;
  let boilerError = "";
  try {
    boilerResult = boilerHeat(boiler);
  } catch (err) {
    boilerError = err instanceof Error ? err.message : "The boiler heat output could not be calculated.";
  }
  const capacity = resolveBoilerCapacity(boilerResult?.heatKcalH ?? null, capacityOverride ?? "");
  const includeCoil = comparison.includeCoil !== false;
  const reportTitle = includeCoil ? "Tank Heat Loss and Heating Coil Report" : "Tank Heat Loss Report";
  const projectName = (data.projectName ?? "").trim();
  const base = import.meta.env.BASE_URL;
  const [logo, regular, bold] = await Promise.all([
    dataUrl(logoUrl),
    dataUrl(`${base}fonts/DejaVuSans.ttf`),
    dataUrl(`${base}fonts/DejaVuSans-Bold.ttf`),
  ]);
  const size = await imageSize(logo);

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  doc.addFileToVFS("DejaVuSans.ttf", regular.split(",")[1]);
  doc.addFont("DejaVuSans.ttf", "DejaVu", "normal");
  doc.addFileToVFS("DejaVuSans-Bold.ttf", bold.split(",")[1]);
  doc.addFont("DejaVuSans-Bold.ttf", "DejaVu", "bold");
  doc.setFont("DejaVu", "normal");
  doc.setProperties({ title: "Heat Loss Report", creator: "ARTI Engineering - Heat Loss" });

  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const now = new Date();
  const generated = now.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

  const logoHeight = 18;
  const logoWidth = logoHeight * size.width / size.height;
  doc.addImage(logo, "JPEG", MARGIN, 10, logoWidth, logoHeight);
  doc.setTextColor(...NAVY);
  doc.setFont("DejaVu", "bold");
  doc.setFontSize(18);
  const titleX = MARGIN + logoWidth + 8;
  const titleWidth = doc.getTextWidth(reportTitle);
  doc.text(reportTitle, titleX, 18);
  doc.setFont("DejaVu", "normal");
  doc.setFontSize(9);
  doc.setTextColor(80, 90, 100);
  doc.text("Comparison of all cargoes · TNO Report 174 M", MARGIN + logoWidth + 8, 25);
  if (projectName) {
    doc.setFont("DejaVu", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...NAVY);
    const nameMax = Math.max(24, width - MARGIN - (titleX + titleWidth + 8));
    let shown = projectName;
    while (shown.length > 1 && doc.getTextWidth(shown) > nameMax) shown = shown.slice(0, -1);
    if (shown !== projectName) shown = `${shown.slice(0, -1)}…`;
    doc.text(shown, width - MARGIN, 18, { align: "right" });
    doc.setFont("DejaVu", "normal");
    doc.setFontSize(9);
    doc.setTextColor(80, 90, 100);
  }
  doc.text(`Generated: ${generated}`, width - MARGIN, 25, { align: "right" });
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, 32, width - MARGIN, 32);

  let y = 40;
  let headingPending = false;

  function heading(title: string, needed = 30) {
    if (y + needed > height - 15) {
      doc.addPage();
      y = 20;
    }
    doc.setFont("DejaVu", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...NAVY);
    doc.text(title, MARGIN, y);
    y += 3;
    headingPending = true;
  }

  function table(head: string[], body: string[][], options: Partial<UserOptions> = {}) {
    headingPending = false;
    autoTable(doc, {
      startY: y,
      head: [head],
      body,
      theme: "grid",
      margin: { top: 18, left: MARGIN, right: MARGIN, bottom: 15 },
      styles: { font: "DejaVu", fontSize: 7.5, cellPadding: { top: 0.9, bottom: 0.9, left: 1.6, right: 1.6 }, textColor: [28, 36, 48], lineColor: [220, 216, 207], lineWidth: 0.1, valign: "middle", overflow: "linebreak" },
      headStyles: { font: "DejaVu", fontStyle: "bold", fillColor: NAVY, textColor: [255, 255, 255], valign: "middle" },
      alternateRowStyles: { fillColor: [248, 246, 241] },
      rowPageBreak: "avoid",
      ...options,
    });
    y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 7;
  }

  function paragraph(text: string) {
    if (headingPending) {
      y += 2.5;
      headingPending = false;
    }
    doc.setFont("DejaVu", "normal");
    doc.setFontSize(8);
    doc.setTextColor(60, 70, 80);
    const lines: string[] = doc.splitTextToSize(text, width - 2 * MARGIN);
    for (const line of lines) {
      if (y > height - 15) {
        doc.addPage();
        y = 20;
      }
      doc.text(line, MARGIN, y);
      y += 3.8;
    }
    y += 2;
  }

  const faces = comparison.faces;
  const rows = comparison.cargoes;

  heading("Tank surfaces");
  const dimensionResult = data.dimensions ? calculateTankAreas(data.dimensions) : null;
  if (dimensionResult?.valid) {
    const modified = applyTankAreas(faces, dimensionResult).filter((face, index) => face.area !== faces[index].area);
    paragraph(`Prismatic tank: length ${dimensionResult.length} m; width ${dimensionResult.width} m; height ${dimensionResult.height} m.` +
      (modified.length ? ` Manually adjusted areas: ${modified.map((face) => face.name).join(", ")}. The table below shows the areas used in the calculation.` : ""));
  }
  table(
    ["Surface", "Type", "Area (m²)", "Adjacent boundary", "Outside temperature (°C)", "Frames"],
    faces.map((f) => [
      f.name,
      f.kind === "wall" ? "Vertical wall" : f.kind === "deck" ? "Deck" : "Bottom",
      fmt(f.area, 1),
      boundaryLabel(f),
      f.boundary === "heated-same" ? "Same as each cargo" : input(f.ambient),
      f.frames === "none" ? "None" : f.frames === "outside" ? "Outside (adjacent side)" :
        f.kind === "bottom" && f.boundary !== "heated-same"
          ? `Inside, ${f.frameOrientation ?? "vertical"}; s = ${input(f.spacing)} m; δ = ${input(f.thicknessMm)} mm`
          : "Inside (cargo side)",
    ]),
  );

  if (includeCoil) {
    const medium = coil.medium === "steam" ? "Steam" : coil.medium === "oil" ? "Thermal oil" : "External angle bars";
    const layout = coil.layout === "horizontal" ? "Horizontal" : coil.layout === "vertical" ? "Vertical" : `Mixed; horizontal fraction ${input(coil.horizontalFraction)}`;
    const coilInputs: [string, string][] = [
      ["Heating medium", medium],
      ["Layout", layout],
    ];
    if (coil.medium !== "external") {
      coilInputs.push(["Inner / outer diameter", `${input(coil.diMm)} / ${input(coil.duMm)} mm`]);
      coilInputs.push(["Figure 2 diameter correction", coil.applyDiameter ? "Applied to TNO cargoes" : "Not applied"]);
    }
    if (coil.medium === "steam") coilInputs.push(["Steam saturation temperature", `${input(coil.steamTw)} °C`]);
    if (coil.medium === "oil") {
      coilInputs.push(["Thermal oil inlet temperature", `${input(coil.oilT1)} °C`]);
      coilInputs.push(["Thermal oil velocity", `${input(coil.oilW)} m/s`]);
    }
    if (coil.medium === "external") {
      coilInputs.push(["Heating medium temperature", `${input(coil.steamTw)} °C`]);
      coilInputs.push(["Angle-bar spacing", `${input(coil.spacingM)} m`]);
      const inside = coil.externalAlpha1Mode === "steam" ? "Steam (α1 = 10,000 kcal/m² h °C)" :
        coil.externalAlpha1Mode === "oil" ? `Thermal oil; ${input(coil.oilT1)} °C; ${input(coil.oilW)} m/s` :
        `Manual α1 = ${input(coil.externalAlpha1)} kcal/m² h °C`;
      coilInputs.push(["Heating medium inside angle bar", inside]);
      coilInputs.push(["Optional overall coefficient k", coil.manualK == null ? "Not entered" : `${input(coil.manualK)} kcal/m² h °C`]);
    }
    if (coil.medium === "external" || coil.layout !== "horizontal") coilInputs.push(["Wall length", `${input(coil.wallLength)} m`]);
    coilInputs.push(["Coil-to-bottom distance", coilGap.trim() ? `${input(coilGap)} mm` : "Not entered"]);

    const pairs: string[][] = [];
    for (let i = 0; i < coilInputs.length; i += 3) {
      const row = coilInputs.slice(i, i + 3).map(([name, value]) => `${name}: ${value}`);
      while (row.length < 3) row.push("");
      pairs.push(row);
    }
    heading("Heating coil inputs");
    table(["", "", ""], pairs, { showHead: false });

  } else if (coilGap.trim()) {
    heading("Bottom heat loss inputs");
    paragraph(`Coil-to-bottom distance: ${input(coilGap)} mm. This distance is used for heat conduction through the tank bottom at a viscosity of 1000 cS or higher.`);
  }

  heading("Cargo inputs", 60);
  table(
    ["Cargo", "Unloading tc (°C)", "Voyage temperature (°C)", "Viscosity (cS)", "Thermal conductivity (kcal/m h °C)"],
    rows.map(({ cargo }) => {
      const s = settings[cargo];
      const entered = s.viscosity.filter((v) => v.cS > 0);
      const viscosity = entered.length
        ? entered.map((v) => `${input(v.cS)} at ${input(v.t)} °C`).join("; ") + " (entered)"
        : isMineralOil(cargo)
          ? `${fmt(mineralViscosity(cargo, num(s.tc)), 2)} at ${input(s.tc)} °C; source points ${MINERAL_OILS[cargo].viscosity.map((v) => `${input(v.cS)} at ${input(v.t)} °C`).join(", ")} (default)`
          : `${input(TABLE_I_VISCOSITY[cargo])} at 40 °C (default)`;
      const conductivity = s.lambda.trim()
        ? `${input(s.lambda)} (entered)`
        : isMineralOil(cargo) ? `${fmt(mineralProperties(cargo, num(s.tc)).conductivity, 4)} (default)`
        : `${fmt(defaultTnoConductivity(cargo)!.conductivity, 4)} (default)`;
      return [cargoName(cargo), input(s.tc), input(s.voyageTc), viscosity, conductivity];
    }),
    { columnStyles: { 0: { cellWidth: 62 }, 3: { cellWidth: 85 } } },
  );

  const totals = rows.map((r) => r.loss?.qtot ?? null);
  const lengths = rows.map((r) => includeCoil ? r.coil?.length ?? null : null);
  const maxTotal = maxOf(totals);
  const maxLength = maxOf(lengths);
  const winners = (values: (number | null)[], max: number | null) =>
    rows.filter((_, i) => isMax(values[i], max)).map((r) => CARGO_LABEL[r.cargo]).join(", ");

  if (y > 45) {
    doc.addPage();
    y = 20;
  }
  heading("Comparison of all cargoes", 80);
  const summary: string[] = [];
  if (maxTotal !== null) summary.push(`Highest total heat loss: ${winners(totals, maxTotal)} — ${fmt(maxTotal, 0)} kcal/h (${fmt(maxTotal * KCAL_H_TO_W / 1000, 2)} kW).`);
  if (maxLength !== null) summary.push(`Longest heating coil: ${winners(lengths, maxLength)} — ${fmt(maxLength, 1)} m.`);
  summary.push("Highest values are highlighted, including ties.");
  paragraph(summary.join("  "));

  table(
    ["Cargo", "Unloading tc (°C)", "Total heat loss (kcal/h)", "Total heat loss (kW)", ...(includeCoil ? ["Coil wall temperature (°C)", "Coil area (m²)", "Heating coil length (m)"] : [])],
    rows.map((r) => [
      cargoName(r.cargo),
      fmt(r.tc, 1),
      r.loss ? fmt(r.loss.qtot, 0) : "Unavailable",
      r.loss ? fmt(r.loss.qtot * KCAL_H_TO_W / 1000, 2) : "Unavailable",
      ...(includeCoil ? [
        r.coil ? fmt(r.coil.tw, 1) : "—",
        r.coil ? fmt(r.coil.fu, 2) : "—",
        r.coil ? fmt(r.coil.length, 1) : "Unavailable",
      ] : []),
    ]),
    {
      columnStyles: { 0: { cellWidth: 65, fontStyle: "bold" } },
      didParseCell: (h: CellHookData) => {
        if (h.section !== "body") return;
        const i = h.row.index, c = h.column.index;
        if (((c === 2 || c === 3) && isMax(totals[i], maxTotal)) || (c === 6 && isMax(lengths[i], maxLength))) {
          h.cell.styles.fillColor = HIGHLIGHT;
          h.cell.styles.fontStyle = "bold";
        }
      },
    },
  );

  for (let start = 0; start < faces.length; start += 7) {
    const indices = faces.map((_, i) => i).slice(start, start + 7);
    const values = indices.map((i) => rows.map((r) => {
      const s = r.surfaces[i];
      return s && !("error" in s) ? s.q : null;
    }));
    const maxima = values.map(maxOf);
    heading("Heat loss through each surface (kcal/h and kW)", 80);
    table(
      ["Cargo", ...indices.map((i) => `${faces[i].name}\n${boundaryLabel(faces[i])}`)],
      rows.map((r, ri) => [
        cargoName(r.cargo),
        ...indices.map((i, ci) => {
          const s = r.surfaces[i];
          if (!s || "error" in s) return "Unavailable";
          return `${fmt(values[ci][ri], 0)} kcal/h${s.wallTemperatureUnknown ? " *" : ""}\n${fmt((values[ci][ri] ?? 0) * KCAL_H_TO_W / 1000, 2)} kW`;
        }),
      ]),
      {
        columnStyles: { 0: { cellWidth: 57, fontStyle: "bold" } },
        didParseCell: (h: CellHookData) => {
          if (h.section === "body" && h.column.index > 0) {
            const c = h.column.index - 1;
            if (isMax(values[c][h.row.index], maxima[c])) {
              h.cell.styles.fillColor = HIGHLIGHT;
              h.cell.styles.fontStyle = "bold";
            }
          }
        },
      },
    );
    if (rows.some((r) => indices.some((i) => {
      const s = r.surfaces[i];
      return s && !("error" in s) && s.wallTemperatureUnknown;
    }))) {
      paragraph("* The adjacent space is warmer than the cargo. Figure 1 does not cover heat flow into the cargo. The surface contributes zero heat loss; incoming heat is not deducted, and its wall temperature is not determined.");
      y += 4;
    }
  }

  for (let start = 0; start < faces.length; start += 7) {
    const indices = faces.map((_, i) => i).slice(start, start + 7);
    heading("Calculated wall temperatures tw (°C)", 80);
    table(
      ["Cargo", ...indices.map((i) => faces[i].name)],
      rows.map((r) => [
        cargoName(r.cargo),
        ...indices.map((i) => {
          const s = r.surfaces[i];
          if (!s || "error" in s) return "Unavailable";
          return s.wallTemperatureUnknown ? "—" : fmt(s.tw, 1);
        }),
      ]),
      { columnStyles: { 0: { cellWidth: 57, fontStyle: "bold" } } },
    );
  }

  heading("Boiler capacity", 50);
  table(
    ["Steam flow", "Pressure", "Steam temperature", "Saturation temperature", "Boiler heat output"],
    [[
      `${input(boiler.flowKgH)} kg/h`,
      `${input(boiler.pressureBar)} bar absolute`,
      `${input(boiler.temperatureC)} °C`,
      boilerResult ? `${fmt(boilerResult.saturationC, 2)} °C` : "—",
      capacity.heatKcalH !== null ? `${fmt(capacity.heatKcalH * KCAL_H_TO_W / 1000, 2)} kW\n${fmt(capacity.heatKcalH, 0)} kcal/h${capacity.overridden ? "\nEntered value" : ""}` : capacity.error || boilerError,
    ]],
  );
  if (capacity.heatKcalH !== null) paragraph(`Boiler capacity: ${fmt(capacity.heatKcalH * KCAL_H_TO_W / 1000, 2)} kW${capacity.overridden ? " (entered)" : ""}.`);
  if (capacity.overridden && boilerResult) paragraph(`Calculated boiler capacity: ${fmt(boilerResult.heatKcalH * KCAL_H_TO_W / 1000, 2)} kW. The entered capacity is used for spare capacity and the heating-up check.`);
  if (capacity.error) paragraph(capacity.error);
  paragraph(boilerResult ? boilerResult.assumption : boilerError);
  paragraph("Spare capacity is the boiler heat output minus the voyage heat loss. Heating-up time is the heat needed to raise each cargo from its voyage temperature to its unloading temperature, divided by that spare capacity.");

  heading("Voyage and heating-up", 80);
  table(
    ["Cargo", "Voyage temperature (°C)", "Voyage heat loss", "Spare capacity ΔQ", "Heating-up time"],
    rows.map((r) => {
      const s = settings[r.cargo];
      const mass = massInKg(s.mass), c = resolveSpecificHeat(r.cargo, s.specificHeat);
      const check = r.voyage && r.voyageTc !== null && capacity.heatKcalH !== null && mass > 0 && c > 0 && Number.isFinite(r.tc) && Number.isFinite(r.voyageTc)
        ? heatingUp(capacity.heatKcalH, r.voyage.qtot, mass, c, r.tc, r.voyageTc) : null;
      const spare = r.voyage && capacity.heatKcalH !== null ? capacity.heatKcalH - r.voyage.qtot : null;
      const status = check
        ? `${check.hours === null || check.reason ? check.reason : formatHeatingTime(check.hours)}\n${fmt(r.voyageTc ?? NaN, 1)} °C to ${fmt(r.tc, 1)} °C\nMass ${input(s.mass)} t; specific heat ${s.specificHeat.trim() ? `${input(s.specificHeat)} (entered)` : `${fmt(c, 3)} (default)`} kcal/kg °C`
        : r.voyageError ?? (capacity.error || (!boilerResult && !capacity.overridden ? boilerError : s.mass || s.specificHeat ? "Check the mass, specific heat and availability of results." : "Not requested"));
      return [
        cargoName(r.cargo),
        r.voyageTc === null ? "—" : Number.isFinite(r.voyageTc) ? fmt(r.voyageTc, 1) : "Invalid",
        r.voyage ? `${fmt(r.voyage.qtot, 0)} kcal/h\n${fmt(r.voyage.qtot * KCAL_H_TO_W / 1000, 2)} kW` : r.voyageTc === null ? "—" : "Unavailable",
        spare !== null ? `${fmt(spare, 0)} kcal/h\n${fmt(spare * KCAL_H_TO_W / 1000, 2)} kW` : "—",
        status,
      ];
    }),
    { columnStyles: { 0: { cellWidth: 57, fontStyle: "bold" }, 4: { cellWidth: 90 } } },
  );

  const issues: string[][] = [];
  for (const r of rows) {
    const grouped = new Map<string, string[]>();
    r.surfaces.forEach((s, i) => {
      if ("error" in s) grouped.set(s.error, [...(grouped.get(s.error) ?? []), faces[i].name]);
    });
    for (const [message, names] of grouped) issues.push([cargoName(r.cargo), `${names.join(", ")}: ${message}`]);
    if (includeCoil && r.coilError) issues.push([cargoName(r.cargo), `Heating coil: ${r.coilError}`]);
  }
  if (issues.length) {
    heading("Unavailable calculations");
    table(["Cargo", "Details"], issues, { columnStyles: { 0: { cellWidth: 57, fontStyle: "bold" } } });
  }

  heading("Notes and sources", 32);
  paragraph("Calculations follow TNO Report 174 M. Where no viscosity was entered for a TNO cargo, the bottom calculation uses the Table I viscosity at 40 °C; the actual viscosity at the film temperature may differ.");
  paragraph(`Crude oil and heavy fuel oil results are approximations. TNO 174 M excludes mineral oils; these results use the natural-convection equations of TNO Report 86 M (1966). Crude oil: ${MINERAL_OILS["crude-oil"].sourceLabel}, density ${fmt(MINERAL_OILS["crude-oil"].density, 1)} kg/m³ at ${MINERAL_OILS["crude-oil"].densityTemperature} °C. Heavy fuel oil: ${MINERAL_OILS.hfo.sourceLabel}, density ${fmt(MINERAL_OILS.hfo.density, 1)} kg/m³ at ${MINERAL_OILS.hfo.densityTemperature} °C. Density is corrected to the cargo temperature. Thermal conductivity and specific heat are estimated at that temperature using Cragoe correlations unless the user entered a conductivity. Crude oil defaults: voyage 45 °C, unloading 55 °C. Heavy fuel oil defaults: voyage 50 °C, unloading 60 °C.`);
  paragraph("1 kcal/h = 0.001163 kW.");

  heading("Default thermal conductivity values and sources", 80);
  paragraph("Default values are constant reference values used only for bottom conduction when the viscosity is 1000 cS or higher. Entered conductivity values override these defaults. 1 W/(m K) = 1 / 1.163 kcal/m h °C.");
  table(
    ["Cargo", "Default λ\n(kcal/m h °C)", "Source value", "Reference temperature", "Source and notes"],
    TNO_CONDUCTIVITY_CARGOS.map((id) => {
      const p = TNO_CONDUCTIVITY[id];
      return [CARGO_LABEL[id], fmt(p.conductivity, 4), p.sourceValue, p.temperature, `${p.sourceLabel}\n${p.note}`];
    }),
    {
      columnStyles: { 0: { cellWidth: 43, fontStyle: "bold" }, 1: { cellWidth: 40 }, 2: { cellWidth: 43 }, 3: { cellWidth: 30 } },
      didDrawCell: (h) => {
        if (h.section === "body" && h.column.index === 4) {
          doc.link(h.cell.x, h.cell.y, h.cell.width, h.cell.height, { url: TNO_CONDUCTIVITY[TNO_CONDUCTIVITY_CARGOS[h.row.index]].source });
        }
      },
    },
  );

  heading("Default specific heat values and sources", 80);
  paragraph("Default specific heat values are constant reference values used for the heating-up check. Entered specific heat values override these defaults. The heating-up check requires the cargo mass and covers sensible heat only. 1 kJ/(kg K) = 1 / 4.1868 kcal/kg °C.");
  table(
    ["Cargo", "Specific heat used\n(kcal/kg °C)", "Default c\n(kcal/kg °C)", "Source value", "Reference temperature", "Source and notes"],
    rows.map(({ cargo }) => {
      const p = SPECIFIC_HEAT[cargo];
      const entered = settings[cargo].specificHeat;
      return [
        cargoName(cargo),
        entered.trim() ? `${input(entered)} (entered)` : `${fmt(p.value, 3)} (default)`,
        fmt(p.value, 3),
        p.sourceValue,
        p.temperature,
        `${p.sourceLabel}\n${p.note}`,
      ];
    }),
    {
      columnStyles: {
        0: { cellWidth: 43, fontStyle: "bold" },
        1: { cellWidth: 35 },
        2: { cellWidth: 30 },
        3: { cellWidth: 40 },
        4: { cellWidth: 30 },
      },
      didDrawCell: (h) => {
        if (h.section === "body" && h.column.index === 5) {
          doc.link(h.cell.x, h.cell.y, h.cell.width, h.cell.height, { url: SPECIFIC_HEAT[rows[h.row.index].cargo].source });
        }
      },
    },
  );

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    if (p > 1) {
      const h = 8;
      const smallLogoWidth = h * size.width / size.height;
      doc.addImage(logo, "JPEG", MARGIN, 5, smallLogoWidth, h);
      doc.setFont("DejaVu", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...NAVY);
      const headerText = projectName || reportTitle;
      const headerMax = width - MARGIN - (MARGIN + smallLogoWidth + 6);
      let shownHeader = headerText;
      while (shownHeader.length > 1 && doc.getTextWidth(shownHeader) > headerMax) shownHeader = shownHeader.slice(0, -1);
      if (shownHeader !== headerText) shownHeader = `${shownHeader.slice(0, -1)}…`;
      doc.text(shownHeader, width - MARGIN, 10.5, { align: "right" });
    }
    doc.setDrawColor(210, 205, 195);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, height - 10, width - MARGIN, height - 10);
    doc.setFont("DejaVu", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(90, 100, 108);
    doc.text("ARTI Engineering", MARGIN, height - 6, );
    doc.text(`Page ${p} of ${pages}`, width - MARGIN, height - 6, { align: "right" });
  }

  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  doc.save(`Heat-Loss-Report-${date}.pdf`);
}
