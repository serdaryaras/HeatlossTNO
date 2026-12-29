import { useEffect, useMemo, useRef, useState } from "react";
import { CARGO_LABEL, KCAL_H_TO_W, KCAL_M2_TO_W, curveLabel, type CargoId, type CurveBook, type Nomograms, type Reading } from "./calc/charts";
import { BALLAST_ALPHA, boundaryLabel, formatHeatingTime, heatLoss, heatingUp, TABLE_I_VISCOSITY, type CoilInput, type FaceInput, type FaceResult } from "./calc/method";
import { PRESETS } from "./presets";
import { CARGOS, CARGO_TEMPERATURES, cargoCalculationArgs, compareCargoes, defaultCargoSettings, massInKg, num, type AllCargoSettings, type CargoSettings } from "./calc/comparison";
import { Comparison, SurfaceComparison } from "./Comparison";
import { MineralOilSources } from "./MineralOilSources";
import { isMineralOil, mineralProperties, mineralViscosity } from "./calc/mineral-oils";
import { defaultTnoConductivity } from "./calc/conductivity";
import { ConductivitySources } from "./ConductivitySources";
import { SPECIFIC_HEAT, resolveSpecificHeat } from "./calc/specific-heat";
import { SpecificHeatSources } from "./SpecificHeatSources";
import companyLogo from "./assets/arti-engineering-logo.jpg";
import { AreaInput } from "./AreaInput";
import { applyTankAreas, calculateTankAreas, EMPTY_TANK_DIMENSIONS, parseDimension, type TankDimensions } from "./calc/tank-dimensions";
import { TemperatureInput } from "./TemperatureInput";
import { NumberInput } from "./NumberInput";
import { boilerHeat, DEFAULT_BOILER, resolveBoilerCapacity, type BoilerInput } from "./calc/steam";
import type { ReportData } from "./pdf-report";
import type { CargoComparison } from "./calc/comparison";
import { buildProject, downloadProject, facesMatchExceptName, parseProject } from "./project-file";

function outsideTemperatureLabel(face: FaceInput): string {
  switch (face.boundary) {
    case "air": return "Outside air / cofferdam temperature (°C)";
    case "wetted": return "Outside seawater temperature (°C)";
    case "unheated":
    case "heated-other":
    case "heated-same": return "Adjacent compartment temperature (°C)";
    case "ballast": return face.ballastState === "empty" ? "Empty ballast tank air temperature (°C)" : "Ballast water temperature (°C)";
  }
}

function fmt(value: number, digits = 1): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

function fmtOuter(value: number): string {
  const digits = Math.abs(value - 8.45) < 1e-9 ? 2 : 1;
  return fmt(value, digits);
}

const QUANTITY: Record<Reading["quantity"], { symbol: string; unit: string }> = {
  alpha: { symbol: "α", unit: "kcal/m² h °C" },
  q: { symbol: "q", unit: "kcal/m² h" },
  alphaI: { symbol: "αi", unit: "kcal/m² h °C" },
  k: { symbol: "k", unit: "kcal/m² h °C" },
};

const CHART_DESCRIPTIONS: Record<number, string> = {
  1: "Heat transfer from the tank surfaces to the surroundings.",
  2: "Heat transfer coefficient α and heat flux q for horizontal heating coils.",
  3: "Heat transfer coefficient α and heat flux q for vertical heating coils.",
  4: "Heat transfer coefficient αi of the thermal oil inside the pipe.",
  5: "Overall heat transfer coefficient k of a wall heated by external angle bars. Start at the α1 axis at the bottom right, move up to your chosen s curve, move horizontally to the α2 curve, and read k on the bottom-left axis.",
};

function range(values: number[], digits: number): string {
  const format = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits === 1 ? 1 : 0 });
  const low = format(Math.min(...values));
  const high = format(Math.max(...values));
  return low === high ? low : `${low}–${high}`;
}

function CargoDetails({ entry, faces }: { entry: CargoComparison; faces: FaceInput[] }) {
  const [open, setOpen] = useState(false);
  const result = entry.loss;
  const coilResult = entry.coil;
  const voyage = entry.voyage;
  const calculatedTc = entry.tc;
  return (
    <details className="cargo-detail" data-cargo={entry.cargo} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{CARGO_LABEL[entry.cargo]}{isMineralOil(entry.cargo) ? " (approximate)" : ""}</summary>
      {open && (
        <div className="cargo-detail-content">
          {!result && (
            <section>
              <h2>Surface results — {CARGO_LABEL[entry.cargo]}</h2>
              <div className="table-wrap">
                <table className="details-table">
                  <thead><tr><th scope="col" className="text">Surface</th><th scope="col" className="text">Calculation details</th></tr></thead>
                  <tbody>
                    {entry.surfaces.map((surface, index) => (
                      <tr key={faces[index].id}>
                        <th scope="row" className="text">{faces[index].name}<div className="si">{boundaryLabel(faces[index])}</div></th>
                        <td className="text">{"error" in surface ? `Unavailable: ${surface.error}` : <>
                          <div>tw = {surface.wallTemperatureUnknown ? "—" : fmt(surface.tw, 1)} °C · Q = {fmt(surface.q, 0)} kcal/h · {fmt(surface.q * KCAL_H_TO_W / 1000, 2)} kW</div>
                          {surface.notes.map((note, i) => <div key={i}>{note}</div>)}
                        </>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {entry.coilError && <p className="warn">Heating coil length unavailable: {entry.coilError}</p>}
        {result && (
          <section>
            <h2>Heat loss</h2>
            <p className="totals">Qtot = {fmt(result.qtot, 0)} kcal/h</p>
            <p className="si">{fmt(result.qtot * KCAL_H_TO_W / 1000, 2)} kW</p>
            {result.warnings.map((warning, index) => <p className="warn" key={index}>{warning}</p>)}
            <p className="muted">αi and αu are the coefficients before frame correction. Heat loss is calculated using the corrected coefficients αic = Ci · αi and αuc = Cu · αu.</p>
            <div className="table-wrap">
              <table className="results-table">
                <colgroup>
                  <col className="surface-col" />
                  <col /><col /><col /><col /><col /><col /><col /><col /><col /><col /><col />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col" className="text">Surface</th>
                    <th scope="col">F<span className="unit">m²</span></th>
                    <th scope="col">tw<span className="unit">calculated wall °C</span></th>
                    <th scope="col">Δt<span className="unit">°C</span></th>
                    <th scope="col">αi<span className="unit">inside</span></th>
                    <th scope="col">Ci<span className="unit">correction</span></th>
                    <th scope="col">αic<span className="unit">corrected inside</span></th>
                    <th scope="col">αu<span className="unit">outside</span></th>
                    <th scope="col">Cu<span className="unit">correction</span></th>
                    <th scope="col">αuc<span className="unit">corrected outside</span></th>
                    <th scope="col">k<span className="unit">overall</span></th>
                    <th scope="col">Q<span className="unit">kcal/h</span></th>
                  </tr>
                </thead>
                <tbody>
                  {result.faces.map((face) => (
                    <tr key={face.id}>
                      <th scope="row" className="text">
                        {face.name}
                        <div className={face.boundary === "ballast" ? "ballast-label" : "si"}>{boundaryLabel(face)}</div>
                        <div className="si">Outside temperature: {fmt(face.outsideTemperature, 1)} °C</div>
                      </th>
                      <td>{fmt(face.area, 1)}</td>
                      <td>{face.wallTemperatureUnknown ? "—" : fmt(face.tw, 1)}</td>
                      <td>{fmt(face.dt, 1)}</td>
                      {face.wallTemperatureUnknown ? <td colSpan={7}>—</td> : <>
                      <td>{fmt(face.alphaI, 1)}<div className="si">{fmt(face.alphaI * KCAL_M2_TO_W / 1000, 4)} kW/m²K</div></td>
                      <td>{fmt(face.cI, 2)}</td>
                      <td>{fmt(face.alphaIc, 1)}</td>
                      <td>{fmtOuter(face.alphaU)}</td>
                      <td>{fmt(face.cU, 2)}</td>
                      <td>{fmtOuter(face.alphaUc)}</td>
                      <td>{fmt(face.k, 2)}</td>
                      </>}
                      <td>{fmt(face.q, 0)}<div className="si">{fmt(face.q * KCAL_H_TO_W / 1000, 2)} kW</div></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" className="text">Total</th>
                    <td>{fmt(result.faces.reduce((sum, face) => sum + face.area, 0), 1)}</td>
                    <td colSpan={9}></td>
                    <td>{fmt(result.qtot, 0)}<div className="si">{fmt(result.qtot * KCAL_H_TO_W / 1000, 2)} kW</div></td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="muted">Units of αi, αic, αu, αuc and k: kcal/m² h °C.</p>
            <p className="overall-formula">k = 1 / (1/αic + 1/αuc) · Q = F · k · Δt (TNO 174 M, pp. 10 and 13). For surfaces in contact with seawater, k = αic (p. 11).</p>
            <h3>Surface calculation details</h3>
            <div className="table-wrap">
              <table className="details-table">
                <colgroup><col className="detail-surface" /><col className="detail-notes" /><col /></colgroup>
                <thead>
                  <tr><th scope="col" className="text">Surface</th><th scope="col" className="text">Calculation details</th><th scope="col" className="text">Chart readings</th></tr>
                </thead>
                <tbody>
                  {result.faces.map((face) => (
                    <tr key={face.id}>
                      <th scope="row" className="text">
                        {face.name}
                        {face.boundary === "ballast" && <div className="ballast-label">Adjacent compartment: {boundaryLabel(face)}</div>}
                      </th>
                      <td className="text">
                        {face.notes.map((note, index) => <div key={index}>{note}</div>)}
                        {face.boundary !== "heated-same" && !face.wallTemperatureUnknown && (
                          <div className="overall-calculation">
                            {face.boundary === "wetted"
                              ? `k = αic = ${fmt(face.k, 2)}`
                              : `k = 1 / (1/${fmt(face.alphaIc, 2)} + 1/${fmt(face.alphaUc, 2)}) = ${fmt(face.k, 2)}`}
                          </div>
                        )}
                      </td>
                      <td className="text">
                        {face.readings.length ? face.readings.map((reading, index) => (
                          <div className="reading" key={index} title={reading.note}>
                            {reading.figure} · {curveLabel(reading.curve)} · {reading.scale}: <strong>{QUANTITY[reading.quantity].symbol} = {fmt(reading.value, reading.quantity === "q" ? 0 : 1)} {QUANTITY[reading.quantity].unit}</strong>
                          </div>
                        )) : <span className="muted">No chart reading used</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {coilResult && (
          <section>
            <h2>Heating coil result</h2>
            <p className="coil-summary">tw = {fmt(coilResult.tw, 1)} °C · {coilResult.external ? "Fe" : "Fu"} = {fmt(coilResult.fu, 2)} m² · L = {fmt(coilResult.length, 1)} m</p>
            {coilResult.qh != null && <p>{coilResult.external && coilResult.qv == null ? "Calculated heat flux" : "Horizontal coil"} q = {fmt(coilResult.qh, 0)} kcal/m² h <span className="si">{fmt(coilResult.qh * KCAL_M2_TO_W / 1000, 3)} kW/m²</span></p>}
            {coilResult.qv != null && <p>Vertical coil qv = {fmt(coilResult.qv, 0)} kcal/m² h <span className="si">{fmt(coilResult.qv * KCAL_M2_TO_W / 1000, 3)} kW/m²</span></p>}
            {coilResult.oil && <p>G = {fmt(coilResult.oil.g, 0)} kg/h · t2 = {fmt(coilResult.oil.t2, 1)} °C · tb = {fmt(coilResult.oil.tb, 1)} °C · αi = {fmt(coilResult.oil.alphaI, 0)} kcal/m² h °C</p>}
            {coilResult.external && <p>α1 = {fmt(coilResult.external.alpha1, 0)} · α2 = {fmt(coilResult.external.alpha2, 1)} · k = {fmt(coilResult.external.k, 1)} kcal/m² h °C · Fe = {fmt(coilResult.external.fe, 2)} m²</p>}
            <div className="table-wrap">
              <table className="readings-table">
                <colgroup><col style={{ width: "13%" }} /><col style={{ width: "25%" }} /><col style={{ width: "14%" }} /><col style={{ width: "12%" }} /><col style={{ width: "17%" }} /><col style={{ width: "19%" }} /></colgroup>
                <thead>
                  <tr>
                    <th scope="col" className="text">Chart</th>
                    <th scope="col" className="text">Curve</th>
                    <th scope="col" className="text">Scale</th>
                    <th scope="col">tw (°C)</th>
                    <th scope="col">Value</th>
                    <th scope="col" className="text">Unit</th>
                  </tr>
                </thead>
                <tbody>
                  {coilResult.readings.map((reading, index) => (
                    <tr key={index} title={reading.note}>
                      <td className="text">{reading.figure}</td>
                      <td className="text">{curveLabel(reading.curve)}</td>
                      <td className="text">{reading.scale}</td>
                      <td>{reading.tw != null ? fmt(reading.tw, 1) : "—"}</td>
                      <td>{QUANTITY[reading.quantity].symbol} = {fmt(reading.value, reading.quantity === "q" ? 0 : 1)}</td>
                      <td className="text">{QUANTITY[reading.quantity].unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!coilResult.external && <p className="muted chart-explanation">The coil length is determined from the heat flux q = α · (tw − tc), calculated using α. The q curves in the chart are provided separately for comparison.</p>}
            {coilResult.readings.filter((r) => r.quantity === "q" && r.figure === "Figure 3" && r.curve === "glycerol").map((r, index) => {
              const alpha = coilResult.readings.find((a) => a.quantity === "alpha" && a.figure === r.figure);
              if (!alpha) return null;
              const calculated = alpha.value * (coilResult.tw - calculatedTc);
              if (calculated <= 0) return null;
              const difference = (r.value / calculated - 1) * 100;
              if (Math.abs(difference) < 5) return null;
              return (
                <p className="warn" key={index}>
                  The printed q curve for glycerol in Figure 3 gives {fmt(r.value, 0)} kcal/m² h. The value calculated as α · (tw − tc) is {fmt(calculated, 0)} kcal/m² h; the chart value is {fmt(Math.abs(difference), 1)}% {difference > 0 ? "higher" : "lower"}. This difference also exists between the two curves in the report's original chart. The length calculation uses α · (tw − tc).
                </p>
              );
            })}
            {coilResult.notes.map((note, index) => <p className="muted" key={index}>{note}</p>)}
          </section>
        )}

        {voyage && voyage.faces.some((face) => face.boundary === "ballast") && (
          <section>
            <h2>Voyage: adjacent ballast tanks</h2>
            {voyage.faces.filter((face) => face.boundary === "ballast").map((face) => (
              <p className="ballast-note" key={face.id}>
                <strong>{face.name} — adjacent compartment: {boundaryLabel(face)}.</strong>{" "}
                Voyage heat loss Q = {fmt(face.q, 0)} kcal/h; outside temperature = {fmt(face.outsideTemperature, 1)} °C; calculated tw = {face.wallTemperatureUnknown ? "—" : fmt(face.tw, 1)} °C; Ci = {face.cI.toLocaleString("en-US", { maximumFractionDigits: 3 })}; Cu = {face.cU.toLocaleString("en-US", { maximumFractionDigits: 3 })}.
              </p>
            ))}
          </section>
        )}
        </div>
      )}
    </details>
  );
}

const SURFACE_DISPLAY_ORDER: Record<string, number> = {
  l: 0, s: 0,
  r: 1, c: 1,
  f: 2,
  a: 3,
  b: 4,
  d: 5,
};

export function App() {
  const [book, setBook] = useState<CurveBook | null>(null);
  const [nom, setNom] = useState<Nomograms | null>(null);
  const [loadError, setLoadError] = useState("");
  const [settings, setSettings] = useState<AllCargoSettings>(defaultCargoSettings);
  const [coilGap, setCoilGap] = useState("");
  const [boiler, setBoiler] = useState<BoilerInput>({
    flowKgH: DEFAULT_BOILER.flowKgH,
    pressureBar: DEFAULT_BOILER.pressureBar,
    temperatureC: DEFAULT_BOILER.temperatureC,
  });
  const [capacityOverride, setCapacityOverride] = useState("");
  const massCopySource = useRef<CargoId | null>(null);
  const massCopyOpen = useRef(true);
  const starboardEdited = useRef(false);
  const aftEdited = useRef(false);
  let boilerResult: ReturnType<typeof boilerHeat> | null = null;
  let boilerError = "";
  try {
    boilerResult = boilerHeat(boiler);
  } catch (err) {
    boilerError = err instanceof Error ? err.message : "The boiler heat output could not be calculated.";
  }
  const capacity = resolveBoilerCapacity(boilerResult?.heatKcalH ?? null, capacityOverride);
  const [faces, setFaces] = useState<FaceInput[]>(PRESETS[0].faces);
  const [dimensions, setDimensions] = useState<TankDimensions>(EMPTY_TANK_DIMENSIONS);
  const dimensionResult = calculateTankAreas(dimensions);
  const hasDimensions = Object.values(dimensions).some((value) => value.trim() !== "");
  const [areaRevision, setAreaRevision] = useState(0);
  const [coil, setCoil] = useState<CoilInput>(PRESETS[0].coil);
  const [includeCoil, setIncludeCoil] = useState(false);
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [projectName, setProjectName] = useState("");
  const [error, setError] = useState("");
  const [comparison, setComparison] = useState<ReturnType<typeof compareCargoes> | null>(null);
  const [chart, setChart] = useState(1);
  const [activeSection, setActiveSection] = useState("tank-inputs");
  const [calculatedInputs, setCalculatedInputs] = useState("");
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const [fileStatus, setFileStatus] = useState("");
  const [fileError, setFileError] = useState("");
  const [calculateOpened, setCalculateOpened] = useState(false);
  const projectFileInput = useRef<HTMLInputElement>(null);
  const currentInputs = JSON.stringify({
    settings: CARGOS.map((id) => {
      const { tc, voyageTc, lambda, viscosity } = settings[id];
      return { tc, voyageTc, lambda, viscosity };
    }),
    faces, coilGap, coil: includeCoil ? coil : null, dimensions, includeCoil,
  });

  function updateSettings(cargo: CargoId, patch: Partial<CargoSettings>) {
    setSettings((current) => ({ ...current, [cargo]: { ...current[cargo], ...patch } }));
  }

  // The first cargo whose mass is edited copies that value to the other cargoes.
  // After any other cargo is edited, later changes stay on that cargo only.
  function updateMass(cargo: CargoId, mass: string) {
    if (massCopySource.current !== null && massCopySource.current !== cargo) massCopyOpen.current = false;
    const copyToOthers = massCopyOpen.current && (massCopySource.current === null || massCopySource.current === cargo);
    if (massCopySource.current === null) massCopySource.current = cargo;
    setSettings((current) => {
      const next = { ...current };
      for (const id of CARGOS) {
        if (id === cargo || copyToOthers) next[id] = { ...current[id], mass };
      }
      return next;
    });
  }

  useEffect(() => {
    Promise.all([
      fetch("./data/curves.json").then((r) => r.json()),
      fetch("./data/nomograms.json").then((r) => r.json()),
    ])
      .then(([curves, nomograms]) => {
        setBook(curves);
        setNom(nomograms);
      })
      .catch(() => setLoadError("The curve data could not be loaded."));
  }, []);

  function applyPreset(id: string) {
    const preset = PRESETS.find((item) => item.id === id);
    if (!preset) return;
    const next = defaultCargoSettings();
    next[preset.cargo] = {
      ...next[preset.cargo],
      tc: String(preset.tc),
      voyageTc: String(preset.voyageTc),
      lambda: preset.lambda,
      viscosity: preset.viscosity.length ? preset.viscosity : [{ t: 40, cS: 0 }],
    };
    setSettings(next);
    setCoilGap(preset.coilToBottomMm);
    setFaces(preset.faces);
    starboardEdited.current = false;
    aftEdited.current = false;
    setDimensions(EMPTY_TANK_DIMENSIONS);
    setAreaRevision((revision) => revision + 1);
    setCoil(preset.coil);
    setIncludeCoil(false);
    setCapacityOverride("");
    massCopySource.current = null;
    massCopyOpen.current = true;
    setBoiler({
      flowKgH: DEFAULT_BOILER.flowKgH,
      pressureBar: DEFAULT_BOILER.pressureBar,
      temperatureC: DEFAULT_BOILER.temperatureC,
    });
    setChart(1);
    setPresetId(preset.id);
    setProjectName("");
    setComparison(null);
    setError("");
    setFileStatus("");
    setFileError("");
    setCalculateOpened(false);
  }

  const surfacePreviews = useMemo(() => {
    const previews: Record<string, { results: FaceResult[]; errors: string[] }> = {};
    if (!book) return previews;
    for (const face of faces) {
      const results: FaceResult[] = [];
      const errors: string[] = [];
      for (const cargo of CARGOS) {
        try {
          results.push(heatLoss({ ...cargoCalculationArgs(book, cargo, settings[cargo], coilGap), faces: [face] }).faces[0]);
        } catch (err) {
          errors.push(`${CARGO_LABEL[cargo]}: ${err instanceof Error ? err.message : "The calculation could not be completed."}`);
        }
      }
      previews[face.id] = { results, errors };
    }
    return previews;
  }, [book, settings, faces, coilGap]);

  function updateFace(id: string, patch: Partial<FaceInput>) {
    if (id === "r") starboardEdited.current = true;
    if (id === "a") aftEdited.current = true;
    const copyToStarboard = id === "l" && !starboardEdited.current && patch.name === undefined;
    const copyToAft = id === "f" && !aftEdited.current && patch.name === undefined;
    setFaces((rows) => rows.map((row) => {
      if (row.id === id || (copyToStarboard && row.id === "r") || (copyToAft && row.id === "a")) return { ...row, ...patch };
      return row;
    }));
  }

  function updateDimension(key: keyof TankDimensions, value: string) {
    const next = { ...dimensions, [key]: value };
    setDimensions(next);
    const result = calculateTankAreas(next);
    if (result.valid) {
      setFaces((rows) => applyTankAreas(rows, result));
      setAreaRevision((revision) => revision + 1);
    }
  }

  function calculate() {
    setError("");
    if (!book || !nom) return;
    if (hasDimensions && !dimensionResult.valid) {
      setError(`${dimensionResult.error} You can also clear all three dimension fields to calculate with the current surface areas.`);
      return;
    }
    const invalidArea = faces.find((face) => !Number.isFinite(face.area) || face.area < 0);
    if (invalidArea) {
      setError(`${invalidArea.name}: enter a valid area or correct the area calculation.`);
      return;
    }
    const invalidTemperature = faces.find((face) => face.boundary !== "heated-same" && !Number.isFinite(face.ambient));
    if (invalidTemperature) {
      setError(`${invalidTemperature.name}: enter a valid outside temperature in °C.`);
      return;
    }
    try {
      const result = compareCargoes({ book, nom, faces, coil, settings, coilGap, includeCoil });
      setComparison(result);
      setReportData(structuredClone({ comparison: result, coil, settings, coilGap, dimensions, boiler, capacityOverride }));
      setPdfError("");
      setCalculatedInputs(currentInputs);
    } catch (err) {
      setComparison(null);
      setError(err instanceof Error ? err.message : "The calculation could not be completed.");
    }
  }

  function changeIncludeCoil(enabled: boolean) {
    setIncludeCoil(enabled);
    if (!enabled) setChart(1);
    if (!comparison || !reportData || !book || !nom) return;
    const result = compareCargoes({
      book, nom,
      faces: reportData.comparison.faces,
      coil: reportData.coil,
      settings: reportData.settings,
      coilGap: reportData.coilGap,
      includeCoil: enabled,
    });
    setComparison(result);
    setReportData({ ...reportData, comparison: structuredClone(result) });

    const previous = JSON.parse(calculatedInputs);
    previous.includeCoil = enabled;
    previous.coil = enabled ? reportData.coil : null;
    setCalculatedInputs(JSON.stringify(previous));
  }

  async function downloadReport() {
    if (!reportData || calculatedInputs !== currentInputs || pdfBusy) return;
    setPdfBusy(true);
    setPdfError("");
    try {
      const { downloadPdfReport } = await import("./pdf-report");
      await downloadPdfReport({
        ...reportData,
        boiler,
        capacityOverride,
        projectName,
        settings: Object.fromEntries(CARGOS.map((id) => [id, {
          ...reportData.settings[id],
          mass: settings[id].mass,
          specificHeat: settings[id].specificHeat,
        }])) as AllCargoSettings,
      });
    } catch (err) {
      setPdfError(`The PDF report could not be created. ${err instanceof Error ? err.message : "Please try again."}`);
    } finally {
      setPdfBusy(false);
    }
  }

  function saveProject() {
    setFileError("");
    downloadProject(buildProject({
      presetId, projectName, includeCoil, coilGap, dimensions, faces, coil, boiler, capacityOverride, settings,
    }));
    setFileStatus("Project saved.");
  }

  async function openProject(file: File) {
    setFileError("");
    setFileStatus("");
    try {
      if (file.size > 1_000_000) throw new Error("The project file is too large.");
      const project = parseProject(await file.text());
      const port = project.faces.find((face) => face.id === "l");
      const starboard = project.faces.find((face) => face.id === "r");
      const front = project.faces.find((face) => face.id === "f");
      const aft = project.faces.find((face) => face.id === "a");
      setSettings(project.settings);
      setCoilGap(project.coilGap);
      setBoiler(project.boiler);
      setCapacityOverride(project.capacityOverride);
      setFaces(project.faces);
      starboardEdited.current = Boolean(port && starboard && !facesMatchExceptName(port, starboard));
      aftEdited.current = Boolean(front && aft && !facesMatchExceptName(front, aft));
      massCopySource.current = null;
      massCopyOpen.current = CARGOS.every((id) => project.settings[id].mass.trim() === "");
      setDimensions(project.dimensions);
      setAreaRevision((revision) => revision + 1);
      setCoil(project.coil);
      setIncludeCoil(project.includeCoil);
      setPresetId(project.presetId);
      setProjectName(project.projectName);
      setChart(1);
      setComparison(null);
      setReportData(null);
      setError("");
      setPdfError("");
      setFileStatus("Project opened. Calculating…");
      setCalculateOpened(true);
    } catch (err) {
      setCalculateOpened(false);
      setFileError(err instanceof Error ? err.message : "The project file could not be opened.");
    }
  }

  useEffect(() => {
    if (!calculateOpened || !book || !nom) return;
    setCalculateOpened(false);
    calculate();
    setFileStatus((status) => status.startsWith("Project opened") ? "Project opened." : status);
  }, [calculateOpened, book, nom]);

  return (
    <>
      <header className="app-header">
        <div className="header-content">
          <div className="company-logo"><img src={companyLogo} alt="ARTI Engineering" width={3756} height={1587} /></div>
          <nav className="header-nav" aria-label="Main navigation">
            <a href="#tank-inputs" className={activeSection === "tank-inputs" ? "active" : undefined} onClick={() => setActiveSection("tank-inputs")}>Tank inputs</a>
            <a href="#calculation-results" className={activeSection === "calculation-results" ? "active" : undefined} onClick={() => setActiveSection("calculation-results")}>Results</a>
            <a href="#reference-figures" className={activeSection === "reference-figures" ? "active" : undefined} onClick={() => setActiveSection("reference-figures")}>Figures</a>
          </nav>
          <div className="header-actions">
            <button type="button" className="quiet" onClick={saveProject}>Save project</button>
            <button type="button" className="quiet" onClick={() => projectFileInput.current?.click()}>Open project</button>
            <input ref={projectFileInput} className="visually-hidden" type="file" accept="application/json,.json" aria-label="Open project file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void openProject(file);
              }} />
            <button type="button" className="quiet header-reset" onClick={() => applyPreset(PRESETS[0].id)}>Reset to example</button>
          </div>
        </div>
      </header>
      <main>
        <div className="page-heading">
          <h1>Heat Loss</h1>
          <label className="project-name">Project name
            <input value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="Optional" maxLength={80} />
          </label>
          <p>{includeCoil ? "Tank heat loss and heating coil calculations" : "Tank heat loss calculations"} based on TNO Report 174 M. Heat loss is shown in kcal/h and kW.</p>
          <p className="muted">Save project stores the entered values and selections in a file. Open project restores that file and calculates.</p>
          {fileStatus && <p className="muted" role="status">{fileStatus}</p>}
          {fileError && <p className="error" role="alert">{fileError}</p>}
        </div>
        {loadError && <div className="error">{loadError}</div>}
        <div className="workspace">
        <div className="input-column" id="tank-inputs">
        <section id="cargo-inputs">
          <h2>Cargoes</h2>
          <p>Define the tank once to compare all eleven cargoes: the nine cargoes in TNO 174 M and approximate results for crude oil and heavy fuel oil. Each cargo uses its own default temperature and properties.</p>
          <details className="advanced">
            <summary>Advanced: optional cargo properties and temperatures</summary>
            <p className="muted">Leave optional properties blank to use the default values. Viscosity affects heat loss through the tank bottom: below 10 cS, 50% of the Figure 1 value is used; from 10 cS to below 1000 cS, 25% is used. At 1000 cS or higher, the calculation uses the cargo's default thermal conductivity unless you enter another value, and the coil-to-bottom distance is required.</p>
            <div className="grid">
              <label>Coil-to-bottom distance for this tank (mm)
                <input value={coilGap} onChange={(e) => setCoilGap(e.target.value)} placeholder="Optional" />
              </label>
            </div>
            <div className="advanced-cargoes">
              {CARGOS.map((id) => {
                const item = settings[id];
                const hasCustom = item.lambda !== "" || item.viscosity.some((v) => v.cS > 0) || item.mass !== "" || item.specificHeat !== "";
                const conductivityDefault = defaultTnoConductivity(id);
                const oilTemperature = isMineralOil(id) ? (Number.isFinite(num(item.tc)) ? num(item.tc) : CARGO_TEMPERATURES[id].unloading) : 40;
                const defaultViscosity = isMineralOil(id) ? mineralViscosity(id, oilTemperature) : TABLE_I_VISCOSITY[id];
                return (
                  <details className="cargo-settings" key={id} data-cargo={id}>
                    <summary>{CARGO_LABEL[id]}<span className="si"> · Unloading {item.tc || "—"} °C · Default viscosity {fmt(defaultViscosity, isMineralOil(id) ? 1 : 0)} cS at {fmt(oilTemperature, isMineralOil(id) ? 1 : 0)} °C{hasCustom ? " · Custom properties entered" : ""}</span></summary>
                    <div className="grid">
                      <label>Unloading temperature tc (°C)
                        <input value={item.tc} onChange={(e) => updateSettings(id, { tc: e.target.value })} />
                      </label>
                      <label>Voyage temperature (°C)
                        <input value={item.voyageTc} onChange={(e) => updateSettings(id, { voyageTc: e.target.value })} />
                      </label>
                      <label>Thermal conductivity λ (kcal/m h °C)
                        <input value={item.lambda} onChange={(e) => updateSettings(id, { lambda: e.target.value })} placeholder={isMineralOil(id) ? `Default ${fmt(mineralProperties(id, oilTemperature).conductivity, 4)}` : `Default ${fmt(defaultTnoConductivity(id)!.conductivity, 4)}`} />
                      </label>
                    </div>
                    {conductivityDefault && (
                      <p className="si conductivity-note">
                        Default thermal conductivity: {fmt(conductivityDefault.conductivity, 4)} kcal/m h °C at {conductivityDefault.temperature}. Source: <a href={conductivityDefault.source} target="_blank" rel="noreferrer">{conductivityDefault.sourceLabel}</a>. {conductivityDefault.note} {item.lambda.trim() ? "The entered value overrides this default." : "Leave the field blank to use the default."}
                      </p>
                    )}
                    <h3>Viscosity</h3>
                    {item.viscosity.map((row, index) => (
                      <div className="row viscosity-row" key={index}>
                        <label>Temperature (°C)<NumberInput key={`visc-t-${areaRevision}-${index}`} value={row.t} onChange={(t) => updateSettings(id, { viscosity: item.viscosity.map((v, i) => i === index ? { ...v, t: t ?? Number.NaN } : v) })} /></label>
                        <label>Viscosity (cS)<NumberInput key={`visc-c-${areaRevision}-${index}`} value={row.cS || null} placeholder={fmt(TABLE_I_VISCOSITY[id], 1)} empty="zero" onChange={(cS) => updateSettings(id, { viscosity: item.viscosity.map((v, i) => i === index ? { ...v, cS: cS ?? 0 } : v) })} /></label>
                      </div>
                    ))}
                    <button type="button" className="secondary" onClick={() => updateSettings(id, { viscosity: [...item.viscosity, { t: 50, cS: 0 }] })}>Add viscosity point</button>
                  </details>
                );
              })}
            </div>
          </details>
          <ConductivitySources />
        </section>

        <section id="tank-surfaces">
          <h2>Tank surfaces</h2>
          <div className="surface-instructions">
            <p className="muted">Enter the temperature outside each tank surface: air or cofferdam, seawater, adjacent compartment, or ballast water. The application calculates the wall temperature tw using TNO 174 M.</p>
            <p className="muted">Enter each area as a number or a calculation, for example 54.6 or 25*(1+1.3). Press Enter or leave the field to show the area to one decimal place.</p>
            <p className="muted">Frame corrections are calculated automatically. Inside frames correct the cargo-side coefficient αi; outside frames correct the adjacent-side coefficient αu. Surfaces without frames use C = 1.</p>
            {faces.some((face) => face.id === "l") && faces.some((face) => face.id === "r") && (
              <p className="muted">Values entered for the Port bulkhead are copied to the Starboard bulkhead. The Starboard bulkhead can then be edited on its own.</p>
            )}
            {faces.some((face) => face.id === "f") && faces.some((face) => face.id === "a") && (
              <p className="muted">Values entered for the Front bulkhead are copied to the Rear bulkhead. The Rear bulkhead can then be edited on its own.</p>
            )}
          </div>
          <div className="tank-dimensions">
            <h3>Prismatic tank dimensions</h3>
            <p className="muted">Enter the dimensions in metres to fill all six surface areas automatically. Port and Starboard = length × height; Forward and Aft (Front and Rear) = width × height; Deck and Bottom = length × width. You can edit each area afterwards. Changing a dimension replaces all six areas with the calculated values.</p>
            {faces.some((face) => face.id === "s" || face.id === "c") && (
              <p className="muted">In this example, the two longitudinal side walls use length × height.</p>
            )}
            <div className="tank-dimension-fields">
              {([
                ["length", "Length (m)"],
                ["width", "Width (m)"],
                ["height", "Height (m)"],
              ] as const).map(([key, label]) => {
                const invalid = dimensions[key].trim() !== "" && !Number.isFinite(parseDimension(dimensions[key]));
                return (
                  <label key={key}>{label}
                    <input type="text" inputMode="decimal" autoComplete="off" value={dimensions[key]}
                      onChange={(e) => updateDimension(key, e.target.value)}
                      aria-invalid={invalid ? true : undefined}
                      aria-describedby={hasDimensions && !dimensionResult.valid ? "tank-dimensions-status" : undefined} />
                  </label>
                );
              })}
            </div>
            {hasDimensions && !dimensionResult.valid && (
              <p id="tank-dimensions-status" className="area-error" role="status">{dimensionResult.error} The current surface areas are unchanged.</p>
            )}
            {dimensionResult.valid && applyTankAreas(faces, dimensionResult).some((face, index) => face.area !== faces[index].area) && (
              <div className="tank-dimensions-restore">
                <span className="si">Some surface areas differ from the areas calculated from these dimensions.</span>
                <button type="button" className="secondary" onClick={() => {
                  setFaces((rows) => applyTankAreas(rows, dimensionResult));
                  setAreaRevision((revision) => revision + 1);
                }}>Restore areas from dimensions</button>
              </div>
            )}
          </div>
          <div className="faces">
            {[...faces].sort((a, b) => {
              const order = (id: string) => {
                if (presetId === "wing" && (id === "s" || id === "c")) return id === "s" ? 1 : 0;
                return SURFACE_DISPLAY_ORDER[id] ?? 99;
              };
              return order(a.id) - order(b.id);
            }).map((face) => {
              const preview = surfacePreviews[face.id];
              const filledBallast = face.boundary === "ballast" && face.ballastState !== "empty";
              const bottomInside = face.kind === "bottom" && face.frames === "inside" && face.boundary !== "heated-same";
              return (
              <div className="face grid" key={face.id}>
                <label className="field-surface">Surface<input value={face.name} onChange={(e) => updateFace(face.id, { name: e.target.value })} /></label>
                <AreaInput key={`area-${areaRevision}`} value={face.area} onChange={(area) => updateFace(face.id, { area })} />
                <label className="field-type">Type
                  <select value={face.kind} onChange={(e) => updateFace(face.id, { kind: e.target.value as FaceInput["kind"] })}>
                    <option value="wall">Vertical wall</option>
                    <option value="deck">Deck</option>
                    <option value="bottom">Bottom</option>
                  </select>
                </label>
                <label className="field-boundary">Boundary
                  <select value={face.boundary} onChange={(e) => {
                    const boundary = e.target.value as FaceInput["boundary"];
                    updateFace(face.id, boundary === "ballast" ? { boundary, ballastState: "filled" } : { boundary, ballastState: undefined });
                  }}>
                    <option value="air">Air / cofferdam</option>
                    <option value="wetted">Wetted wall</option>
                    <option value="unheated">Unheated adjacent cargo</option>
                    <option value="heated-other">Heated adjacent tank, different tc</option>
                    <option value="heated-same">Heated adjacent tank, same tc</option>
                    <option value="ballast">Ballast tank</option>
                  </select>
                </label>
                <label className="field-frames">Frames
                  <select value={face.frames} onChange={(e) => updateFace(face.id, { frames: e.target.value as FaceInput["frames"] })}>
                    <option value="none">None</option>
                    <option value="inside">Inside (cargo side)</option>
                    <option value="outside">Outside (adjacent side)</option>
                  </select>
                </label>
                {face.boundary === "ballast" && (
                  <label className="field-ballast">Ballast tank condition
                    <select value={face.ballastState ?? "filled"} onChange={(e) => updateFace(face.id, { ballastState: e.target.value as "filled" | "empty" })}>
                      <option value="filled">Filled with water</option>
                      <option value="empty">Empty</option>
                    </select>
                  </label>
                )}
                {face.boundary === "heated-same" ? (
                  <div className="calculated-field field-temperature">Adjacent compartment temperature (°C)<output>Same as each cargo</output></div>
                ) : (
                  <TemperatureInput key={areaRevision} label={outsideTemperatureLabel(face)} value={face.ambient} onChange={(ambient) => updateFace(face.id, { ambient })} />
                )}
                {bottomInside && (
                  <label>Frame orientation
                    <select value={face.frameOrientation ?? "vertical"} onChange={(e) => updateFace(face.id, { frameOrientation: e.target.value as "vertical" | "horizontal" })}>
                      <option value="vertical">Vertical</option>
                      <option value="horizontal">Horizontal</option>
                    </select>
                  </label>
                )}
                {bottomInside && (
                  <>
                    <label>Spacing s (m)<NumberInput key={`spacing-${areaRevision}`} value={face.spacing} onChange={(spacing) => updateFace(face.id, { spacing: spacing ?? Number.NaN })} /></label>
                    <label>Thickness δ (mm)<NumberInput key={`thickness-${areaRevision}`} value={face.thicknessMm} onChange={(thicknessMm) => updateFace(face.id, { thicknessMm: thicknessMm ?? Number.NaN })} /></label>
                  </>
                )}
                <div className="face-summary" aria-live="polite">
                  {face.boundary === "ballast" && (
                    <div className="ballast-note">
                      <strong>Adjacent compartment: {boundaryLabel(face)}.</strong>{" "}
                      {filledBallast
                        ? `Enter the ballast water temperature. The wall temperature is taken as the ballast water temperature, and αu = ${BALLAST_ALPHA} kcal/m² h °C, as in TNO 174 M.`
                        : "The empty ballast tank is calculated as an air-bordering surface with αu = 6.5 kcal/m² h °C."}
                    </div>
                  )}
                  {preview ? (
                    <>
                      {preview.results.length > 0 && (
                        <>
                          <div><strong>Calculated wall temperature across cargoes: </strong>tw = {preview.results.some((r) => !r.wallTemperatureUnknown) ? range(preview.results.filter((r) => !r.wallTemperatureUnknown).map((r) => r.tw), 1) : "—"} °C · Δt = {range(preview.results.map((r) => r.dt), 1)} °C</div>
                          <div>
                            <strong>Automatic frame correction across cargoes: </strong>
                            Ci = {range(preview.results.map((r) => r.cI), 3)} · Cu = {range(preview.results.map((r) => r.cU), 3)}.{" "}
                            {face.boundary === "heated-same"
                              ? "No heat is transferred to the adjacent tank at the same temperature."
                              : face.frames === "inside"
                                ? "Applied to the cargo-side coefficient αi."
                                : face.frames === "outside"
                                  ? "Applied to the adjacent-side coefficient αu."
                                  : "No frame correction is applied."}
                          </div>
                        </>
                      )}
                      {preview.errors.length > 0 && (
                        <details>
                          <summary>Unavailable for {preview.errors.length} of {CARGOS.length} cargoes</summary>
                          <ul>{preview.errors.map((err, index) => <li key={index}>{err}</li>)}</ul>
                        </details>
                      )}
                    </>
                  ) : <div>Loading…</div>}
                </div>
              </div>
              );
            })}
          </div>
        </section>

        <div className="coil-toggle-bar">
          <label className="coil-toggle">
            <input type="checkbox" role="switch" checked={includeCoil} disabled={pdfBusy}
              onChange={(e) => changeIncludeCoil(e.target.checked)} />
            <span className="coil-toggle-track" aria-hidden="true" />
            <span>Include heating coil calculation</span>
          </label>
          <span className="si">{includeCoil ? "Heating coil inputs and results are included in the app and PDF report." : "Heating coil inputs and results are excluded from the app and PDF report."}</span>
        </div>

        {includeCoil && <section id="heating-coil">
          <h2>Heating coil</h2>
          <div className="grid">
            <label>Heating medium
              <select value={coil.medium} onChange={(e) => setCoil({ ...coil, medium: e.target.value as CoilInput["medium"] })}>
                <option value="steam">Steam</option>
                <option value="oil">Thermal oil</option>
                <option value="external">External angle bars</option>
              </select>
            </label>
            <label>Layout
              <select value={coil.layout} onChange={(e) => setCoil({ ...coil, layout: e.target.value as CoilInput["layout"] })}>
                <option value="horizontal">Horizontal</option>
                <option value="vertical">Vertical</option>
                <option value="mixed">Mixed</option>
              </select>
            </label>
            <label>Horizontal fraction<NumberInput key={`coil-fraction-${areaRevision}`} value={coil.horizontalFraction} onChange={(horizontalFraction) => setCoil({ ...coil, horizontalFraction: horizontalFraction ?? Number.NaN })} /></label>
            <label>di (mm)<NumberInput key={`coil-di-${areaRevision}`} value={coil.diMm} onChange={(diMm) => setCoil({ ...coil, diMm: diMm ?? Number.NaN })} /></label>
            <label>du (mm)<NumberInput key={`coil-du-${areaRevision}`} value={coil.duMm} onChange={(duMm) => setCoil({ ...coil, duMm: duMm ?? Number.NaN })} /></label>
            {coil.medium !== "oil" && (
              <label>{coil.medium === "steam" ? "Steam saturation temperature (°C)" : "Heating medium temperature (°C)"}<NumberInput key={`coil-tw-${areaRevision}`} value={coil.steamTw} onChange={(steamTw) => setCoil({ ...coil, steamTw: steamTw ?? Number.NaN })} /></label>
            )}
            <label>Oil t1 (°C)<NumberInput key={`coil-t1-${areaRevision}`} value={coil.oilT1} onChange={(oilT1) => setCoil({ ...coil, oilT1: oilT1 ?? Number.NaN })} /></label>
            <label>Oil velocity w (m/s)<NumberInput key={`coil-w-${areaRevision}`} value={coil.oilW} onChange={(oilW) => setCoil({ ...coil, oilW: oilW ?? Number.NaN })} /></label>
            <label>Angle-bar spacing s (m)<NumberInput key={`coil-s-${areaRevision}`} value={coil.spacingM} onChange={(spacingM) => setCoil({ ...coil, spacingM: spacingM ?? Number.NaN })} /></label>
            <label>Wall length (m)<NumberInput key={`coil-wall-${areaRevision}`} value={coil.wallLength} onChange={(wallLength) => setCoil({ ...coil, wallLength: wallLength ?? Number.NaN })} /></label>
            <label>Optional k (kcal/m² h °C)<NumberInput key={`coil-k-${areaRevision}`} value={coil.manualK} empty="null" onChange={(manualK) => setCoil({ ...coil, manualK })} /></label>
          </div>
          {coil.medium === "external" && (
            <div className="grid external-options">
              <label>Heating medium inside the angle bar
                <select value={coil.externalAlpha1Mode} onChange={(e) => setCoil({ ...coil, externalAlpha1Mode: e.target.value as CoilInput["externalAlpha1Mode"] })}>
                  <option value="steam">Steam (α1 = 10,000)</option>
                  <option value="oil">Thermal oil</option>
                  <option value="manual">Enter α1 manually</option>
                </select>
              </label>
              {coil.externalAlpha1Mode === "manual" && (
                <label>α1 (kcal/m² h °C)
                  <NumberInput key={`coil-alpha1-${areaRevision}`} value={coil.externalAlpha1} onChange={(externalAlpha1) => setCoil({ ...coil, externalAlpha1: externalAlpha1 ?? Number.NaN })} />
                </label>
              )}
            </div>
          )}
          {coil.medium !== "external" && <label className="row diameter-option">
            <input type="checkbox" checked={coil.applyDiameter} onChange={(e) => setCoil({ ...coil, applyDiameter: e.target.checked })} />
            Apply Figure 2 diameter correction
          </label>}
        </section>}

        <section className={includeCoil ? undefined : "full-width-section"}>
          <h2>Heating-up check</h2>
          <p className="muted">The voyage heat loss is calculated automatically for each cargo at its voyage temperature. Spare capacity is the boiler heat output minus that voyage heat loss. To calculate the heating-up time, enter the mass of each cargo in metric tonnes (1 t = 1,000 kg). Entering a mass copies it to the other cargoes. You can then change any cargo mass on its own. The time is the heat needed to raise that cargo from its voyage temperature to its unloading temperature, divided by the spare boiler capacity. The calculation uses the default specific heat unless you enter another value.</p>
          <div className="grid">
            <label>Boiler steam flow (kg/h)<input value={boiler.flowKgH} onChange={(e) => setBoiler({ ...boiler, flowKgH: e.target.value })} /></label>
            <label>Boiler pressure (bar absolute)<input value={boiler.pressureBar} onChange={(e) => setBoiler({ ...boiler, pressureBar: e.target.value })} /></label>
            <label>Boiler steam temperature (°C)<input value={boiler.temperatureC} onChange={(e) => setBoiler({ ...boiler, temperatureC: e.target.value })} /></label>
          </div>
          {boilerResult ? (
            <p className="muted">Boiler heat output: {fmt(boilerResult.heatKcalH, 0)} kcal/h ({fmt(boilerResult.heatKcalH * KCAL_H_TO_W / 1000, 2)} kW). Saturation temperature at {fmt(boilerResult.pressureBar, 2)} bar absolute: {fmt(boilerResult.saturationC, 2)} °C.</p>
          ) : <p className="warn">{boilerError}</p>}
          {boilerResult?.belowSaturation && <p className="warn">{boilerResult.assumption}</p>}
          {boilerResult && !boilerResult.belowSaturation && <p className="muted">{boilerResult.assumption}</p>}
          {capacity.heatKcalH !== null && (
            <p className="boiler-capacity">Boiler capacity: {fmt(capacity.heatKcalH * KCAL_H_TO_W / 1000, 2)} kW{capacity.overridden ? " (entered)" : ""}</p>
          )}
          <div className="grid">
            <label>Boiler capacity override (kW)
              <input value={capacityOverride} onChange={(e) => setCapacityOverride(e.target.value)} placeholder={boilerResult ? fmt(boilerResult.heatKcalH * KCAL_H_TO_W / 1000, 2) : "Optional"} />
            </label>
          </div>
          {capacity.overridden && boilerResult && <p className="muted">Calculated boiler capacity: {fmt(boilerResult.heatKcalH * KCAL_H_TO_W / 1000, 2)} kW. The entered capacity is used for spare capacity and the heating-up check.</p>}
          {capacity.error && <p className="warn">{capacity.error}</p>}
          {capacity.overridden && <button type="button" className="secondary" onClick={() => setCapacityOverride("")}>Use calculated capacity</button>}
          <details className="advanced">
            <summary>Advanced: optional heating-up properties</summary>
            <div className="table-wrap">
              <table className="heating-inputs">
                <thead><tr><th scope="col" className="text">Cargo</th><th scope="col">Mass M<span className="unit">t</span></th><th scope="col">Specific heat c<span className="unit">kcal/kg °C</span></th></tr></thead>
                <tbody>
                  {CARGOS.map((id) => (
                    <tr key={id}>
                      <th scope="row" className="text">{CARGO_LABEL[id]}</th>
                      <td><input aria-label={`${CARGO_LABEL[id]} mass (t)`} value={settings[id].mass} onChange={(e) => updateMass(id, e.target.value)} placeholder="Optional" /></td>
                      <td><input aria-label={`${CARGO_LABEL[id]} specific heat (kcal/kg °C)`} value={settings[id].specificHeat} onChange={(e) => updateSettings(id, { specificHeat: e.target.value })} placeholder={fmt(SPECIFIC_HEAT[id].value, 3)} title={`Default: ${fmt(SPECIFIC_HEAT[id].value, 3)} kcal/kg °C; reference temperature: ${SPECIFIC_HEAT[id].temperature}. ${SPECIFIC_HEAT[id].sourceLabel}. Leave blank to use the default.`} />
                        <div className="specific-heat-hint">{settings[id].specificHeat.trim() ? `Default: ${fmt(SPECIFIC_HEAT[id].value, 3)}` : "Default value"}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="si conductivity-note">Leave specific heat blank to use the default shown in the field. Entered values override the defaults.</p>
            <SpecificHeatSources />
          </details>
        </section>

        </div>
        <div className="results-column" id="calculation-results">
        <section className="calculate-actions" aria-labelledby="calculation-actions-heading">
          <div className="calculation-actions-text">
            <h2 id="calculation-actions-heading">Calculation results</h2>
            <p className="muted">{includeCoil ? "Compare heat loss and heating coil lengths for all eleven cargoes." : "Compare heat loss for all eleven cargoes."}</p>
          </div>
          <div className="calculation-actions-buttons">
            <button type="button" onClick={calculate} disabled={!book || !nom}>Calculate</button>
            <button type="button" className="secondary" onClick={downloadReport} disabled={!reportData || calculatedInputs !== currentInputs || pdfBusy}>
              {pdfBusy ? "Creating PDF…" : "Download PDF report"}
            </button>
          </div>
          {calculatedInputs !== currentInputs && <p className="muted calculation-actions-message">Recalculate to download a report with the current inputs.</p>}
          {error && <p className="error calculation-actions-message" role="alert">{error}</p>}
          {pdfError && <p className="error calculation-actions-message" role="alert">{pdfError}</p>}
        </section>
        {comparison && (
          <>
            <Comparison comparison={comparison} stale={calculatedInputs !== currentInputs} />
            <SurfaceComparison comparison={comparison} stale={calculatedInputs !== currentInputs} />
            <MineralOilSources includeCoil={includeCoil} />
            <section id="voyage-results">
              <h2>Voyage and heating-up for all cargoes</h2>
              {calculatedInputs !== currentInputs && <p className="warn" role="status">The inputs have changed. Select Calculate to update the results.</p>}
              <div className="table-wrap">
                <table className="voyage-table">
                  <colgroup><col style={{ width: "22%" }} /><col style={{ width: "15%" }} /><col style={{ width: "19%" }} /><col style={{ width: "19%" }} /><col style={{ width: "25%" }} /></colgroup>
                  <thead>
                    <tr>
                      <th scope="col" className="text">Cargo</th>
                      <th scope="col">Voyage temperature<span className="unit">°C</span></th>
                      <th scope="col">Voyage heat loss</th>
                      <th scope="col">Spare capacity ΔQ</th>
                      <th scope="col" className="text">Heating-up time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.cargoes.map((entry) => {
                      const item = settings[entry.cargo];
                      const mass = massInKg(item.mass), specificHeat = resolveSpecificHeat(entry.cargo, item.specificHeat);
                      const check = entry.voyage && entry.voyageTc !== null && capacity.heatKcalH !== null && mass > 0 && specificHeat > 0 && Number.isFinite(entry.tc) && Number.isFinite(entry.voyageTc)
                        ? heatingUp(capacity.heatKcalH, entry.voyage.qtot, mass, specificHeat, entry.tc, entry.voyageTc) : null;
                      const spare = entry.voyage && capacity.heatKcalH !== null ? capacity.heatKcalH - entry.voyage.qtot : null;
                      return (
                        <tr key={entry.cargo}>
                          <th scope="row" className="text">{CARGO_LABEL[entry.cargo]}{isMineralOil(entry.cargo) && <div className="si">Approximate</div>}</th>
                          <td>{entry.voyageTc === null ? "—" : Number.isFinite(entry.voyageTc) ? fmt(entry.voyageTc, 1) : "Invalid"}</td>
                          <td>{entry.voyage ? <>{fmt(entry.voyage.qtot, 0)} kcal/h<div className="si">{fmt(entry.voyage.qtot * KCAL_H_TO_W / 1000, 2)} kW</div></> : entry.voyageTc === null ? "—" : <span title={entry.voyageError ?? ""}>Unavailable</span>}</td>
                          <td>{spare !== null ? <>{fmt(spare, 0)} kcal/h<div className="si">{fmt(spare * KCAL_H_TO_W / 1000, 2)} kW</div></> : "—"}</td>
                          <td className="text">
                            {check ? <>{check.hours === null || check.reason ? check.reason : formatHeatingTime(check.hours)}<div className="si">{fmt(entry.voyageTc ?? NaN, 1)} °C to {fmt(entry.tc, 1)} °C</div><div className="si">Mass: {item.mass.trim()} t</div><div className="si">c = {item.specificHeat.trim() ? `${item.specificHeat.trim()} (entered)` : `${fmt(specificHeat, 3)} (default)`} kcal/kg °C</div></> : <span className="muted">{entry.voyageError ?? (capacity.error || (!boilerResult && !capacity.overridden ? boilerError : item.mass || item.specificHeat ? "Check the mass, specific heat and availability of results." : "Optional: enter mass."))}</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="cargo-details">
              <h2>Calculation details</h2>
              <p className="muted">{includeCoil ? "Expand any cargo to see its surface coefficients, wall temperatures and heating coil calculation." : "Expand any cargo to see its surface coefficients and wall temperatures."}</p>
              {comparison.cargoes.map((entry) => <CargoDetails key={entry.cargo} entry={entry} faces={comparison.faces} />)}
            </section>
          </>
        )}

        </div>
        </div>
        <div className="figures-below">
        <section id="reference-figures">
          <h2>Figures</h2>
          <div className="row">
            {(includeCoil ? [1, 2, 3, 4, 5] : [1]).map((n) => <button key={n} type="button" className={chart === n ? "" : "secondary"} onClick={() => setChart(n)}>Figure {n}</button>)}
          </div>
          <img className="chart" src={`./figures/fig${chart}.png`} alt={`TNO 174 M Figure ${chart}`} />
          <p className="muted">{CHART_DESCRIPTIONS[chart]} Chart-based calculations are limited to the ranges covered by the charts. TNO 174 M does not apply to mineral oil products; crude oil and heavy fuel oil use the separate approximation described with the comparison results.</p>
        </section>
        </div>
      </main>
    </>
  );
}
