import { useEffect, useMemo, useState } from "react";
import { CARGO_LABEL, KCAL_H_TO_W, KCAL_M2_TO_W, curveLabel, curveRef, type CargoId, type CurveBook, type Nomograms, type Reading } from "./calc/charts";
import { BALLAST_ALPHA, boundaryLabel, heatLoss, heatingUp, sizeCoil, TABLE_I_VISCOSITY, type CoilInput, type FaceInput, type FaceResult, type ViscPoint } from "./calc/method";
import { PRESETS } from "./presets";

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

const CARGOS = Object.keys(CARGO_LABEL) as CargoId[];

function num(value: string): number {
  const text = value.trim();
  if (/^[+-]?[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(text)) {
    return Number(text.replace(/,/g, ""));
  }
  return Number(text);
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

export function App() {
  const [book, setBook] = useState<CurveBook | null>(null);
  const [nom, setNom] = useState<Nomograms | null>(null);
  const [loadError, setLoadError] = useState("");
  const [cargo, setCargo] = useState<CargoId>("palm-oil");
  const [tc, setTc] = useState("50");
  const [voyageTc, setVoyageTc] = useState("35");
  const [lambda, setLambda] = useState("");
  const [coilGap, setCoilGap] = useState("");
  const [mass, setMass] = useState("");
  const [specificHeat, setSpecificHeat] = useState("");
  const [rate, setRate] = useState("0.125");
  const [viscosity, setViscosity] = useState<ViscPoint[]>([{ t: 40, cS: 0 }]);
  const [faces, setFaces] = useState<FaceInput[]>(PRESETS[0].faces);
  const [coil, setCoil] = useState<CoilInput>(PRESETS[0].coil);
  const [printed, setPrinted] = useState(PRESETS[0].printed);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ReturnType<typeof heatLoss> | null>(null);
  const [voyage, setVoyage] = useState<ReturnType<typeof heatLoss> | null>(null);
  const [coilResult, setCoilResult] = useState<ReturnType<typeof sizeCoil> | null>(null);
  const [chart, setChart] = useState(1);
  const [calculatedTc, setCalculatedTc] = useState(50);
  const [calculatedInputs, setCalculatedInputs] = useState("");
  const currentInputs = JSON.stringify({ cargo, tc, voyageTc, faces, viscosity, lambda, coilGap, coil });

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

  const chartNote = useMemo(() => curveRef(cargo, 1), [cargo]);

  function applyPreset(id: string) {
    const preset = PRESETS.find((item) => item.id === id);
    if (!preset) return;
    setCargo(preset.cargo);
    setTc(String(preset.tc));
    setVoyageTc(String(preset.voyageTc));
    setLambda(preset.lambda);
    setCoilGap(preset.coilToBottomMm);
    setViscosity(preset.viscosity.length ? preset.viscosity : [{ t: 40, cS: 0 }]);
    setFaces(preset.faces);
    setCoil(preset.coil);
    setPrinted(preset.printed);
    setResult(null);
    setCoilResult(null);
    setVoyage(null);
    setError("");
  }

  const surfacePreviews = useMemo(() => {
    const previews: Record<string, FaceResult | string> = {};
    if (!book) return previews;
    const visc = viscosity.filter((row) => row.cS > 0);
    for (const face of faces) {
      try {
        previews[face.id] = heatLoss({
          book,
          cargo,
          tc: num(tc),
          faces: [face],
          viscosity: visc,
          lambda: lambda ? num(lambda) : null,
          coilToBottomMm: coilGap ? num(coilGap) : null,
        }).faces[0];
      } catch (err) {
        previews[face.id] = err instanceof Error ? err.message : "The frame correction could not be calculated.";
      }
    }
    return previews;
  }, [book, cargo, tc, faces, viscosity, lambda, coilGap]);

  function updateFace(id: string, patch: Partial<FaceInput>) {
    setFaces((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function calculate() {
    setError("");
    if (!book || !nom) return;
    try {
      const visc = viscosity.filter((row) => row.cS > 0);
      const loss = heatLoss({
        book,
        cargo,
        tc: num(tc),
        faces,
        viscosity: visc,
        lambda: lambda ? num(lambda) : null,
        coilToBottomMm: coilGap ? num(coilGap) : null,
      });
      const sized = sizeCoil({ book, nom, cargo, tc: num(tc), qtot: loss.qtot, coil });
      let voyageLoss = null;
      if (voyageTc) {
        voyageLoss = heatLoss({
          book,
          cargo,
          tc: num(voyageTc),
          faces,
          viscosity: visc,
          lambda: lambda ? num(lambda) : null,
          coilToBottomMm: coilGap ? num(coilGap) : null,
        });
      }
      setResult(loss);
      setCoilResult(sized);
      setCalculatedTc(num(tc));
      setCalculatedInputs(currentInputs);
      setVoyage(voyageLoss);
    } catch (err) {
      setResult(null);
      setCoilResult(null);
      setError(err instanceof Error ? err.message : "The calculation could not be completed.");
    }
  }

  const heatCheck =
    result && voyage && mass && specificHeat && rate
      ? heatingUp(result.qtot, voyage.qtot, num(mass), num(specificHeat), num(rate))
      : null;

  return (
    <>
      <header>
        <h1>Heat Loss</h1>
        <p>Tank heat loss and heating coil calculations based on TNO Report 174 M. Results are given in the report's units, with SI equivalents shown alongside.</p>
      </header>
      <main>
        {loadError && <div className="error">{loadError}</div>}
        <section>
          <h2>Report examples</h2>
          <div className="row">
            {PRESETS.map((preset) => (
              <button key={preset.id} className="secondary" type="button" onClick={() => applyPreset(preset.id)}>
                {preset.title}
              </button>
            ))}
          </div>
          <p className="muted">{printed}</p>
        </section>

        <section>
          <h2>Cargo</h2>
          <div className="grid">
            <label>Cargo
              <select value={cargo} onChange={(e) => setCargo(e.target.value as CargoId)}>
                {CARGOS.map((id) => <option key={id} value={id}>{CARGO_LABEL[id]}</option>)}
              </select>
            </label>
            <label>Unloading temperature tc (°C)
              <input value={tc} onChange={(e) => setTc(e.target.value)} />
            </label>
            <label>Voyage temperature (°C)
              <input value={voyageTc} onChange={(e) => setVoyageTc(e.target.value)} />
            </label>
            <label>Thermal conductivity λ (kcal/m h °C)
              <input value={lambda} onChange={(e) => setLambda(e.target.value)} placeholder="Enter a value" />
            </label>
            <label>Coil-to-bottom distance (mm)
              <input value={coilGap} onChange={(e) => setCoilGap(e.target.value)} />
            </label>
          </div>
          <p className="muted">{chartNote.rule} (curve cargo temperature {chartNote.chartTc} °C). Enter your cargo's thermal conductivity, specific heat and viscosity in the corresponding fields.</p>
          <h3>Viscosity</h3>
          <p className="muted">Enter the cargo viscosity at the film temperature to calculate heat loss through the tank bottom. If left blank, the calculation assumes the Table I viscosity of {TABLE_I_VISCOSITY[cargo]} cS at 40 °C for {CARGO_LABEL[cargo]}. If the viscosity at the film temperature is below 10 cS, 50% of the Figure 1 value is used; between 10 cS and 1000 cS, 25% is used. At a viscosity of 1000 cS or higher, thermal conductivity and the coil-to-bottom distance are required.</p>
          {viscosity.map((row, index) => (
            <div className="row" key={index}>
              <label>Temperature (°C)<input value={row.t} onChange={(e) => setViscosity((rows) => rows.map((item, i) => i === index ? { ...item, t: num(e.target.value) } : item))} /></label>
              <label>Viscosity (cS)<input value={row.cS || ""} onChange={(e) => setViscosity((rows) => rows.map((item, i) => i === index ? { ...item, cS: num(e.target.value) } : item))} /></label>
            </div>
          ))}
          <button type="button" className="secondary" onClick={() => setViscosity((rows) => [...rows, { t: 50, cS: 0 }])}>Add viscosity point</button>
        </section>

        <section>
          <h2>Tank surfaces</h2>
          <p className="muted">Enter the temperature outside each tank surface: air or cofferdam, seawater, adjacent compartment, or ballast water. The application calculates the wall temperature tw using TNO 174 M.</p>
          <p className="muted">Frame corrections are calculated automatically. Inside frames correct the cargo-side coefficient αi; outside frames correct the adjacent-side coefficient αu. Surfaces without frames use C = 1.</p>
          <div className="faces">
            {faces.map((face) => {
              const preview = surfacePreviews[face.id];
              const filledBallast = face.boundary === "ballast" && face.ballastState !== "empty";
              const bottomInside = face.kind === "bottom" && face.frames === "inside" && face.boundary !== "heated-same";
              return (
              <div className="face grid" key={face.id}>
                <label>Surface<input value={face.name} onChange={(e) => updateFace(face.id, { name: e.target.value })} /></label>
                <label>Area F (m²)<input value={face.area} onChange={(e) => updateFace(face.id, { area: num(e.target.value) })} /></label>
                <label>Type
                  <select value={face.kind} onChange={(e) => updateFace(face.id, { kind: e.target.value as FaceInput["kind"] })}>
                    <option value="wall">Vertical wall</option>
                    <option value="deck">Deck</option>
                    <option value="bottom">Bottom</option>
                  </select>
                </label>
                <label>Boundary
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
                {face.boundary === "ballast" && (
                  <label>Ballast tank condition
                    <select value={face.ballastState ?? "filled"} onChange={(e) => updateFace(face.id, { ballastState: e.target.value as "filled" | "empty" })}>
                      <option value="filled">Filled with water</option>
                      <option value="empty">Empty</option>
                    </select>
                  </label>
                )}
                {face.boundary === "heated-same" ? (
                  <div className="calculated-field">Adjacent compartment temperature (°C)<output>{fmt(num(tc), 1)} (same as cargo)</output></div>
                ) : (
                  <label>{outsideTemperatureLabel(face)}<input value={face.ambient} onChange={(e) => updateFace(face.id, { ambient: num(e.target.value) })} /></label>
                )}
                <label>Frames
                  <select value={face.frames} onChange={(e) => updateFace(face.id, { frames: e.target.value as FaceInput["frames"] })}>
                    <option value="none">None</option>
                    <option value="inside">Inside (cargo side)</option>
                    <option value="outside">Outside (adjacent side)</option>
                  </select>
                </label>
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
                    <label>Spacing s (m)<input value={face.spacing} onChange={(e) => updateFace(face.id, { spacing: num(e.target.value) })} /></label>
                    <label>Thickness δ (mm)<input value={face.thicknessMm} onChange={(e) => updateFace(face.id, { thicknessMm: num(e.target.value) })} /></label>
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
                  {typeof preview === "object" && (
                    <div><strong>Calculated wall temperature: </strong>tw = {fmt(preview.tw, 1)} °C · Δt = {fmt(preview.dt, 1)} °C</div>
                  )}
                  <div>
                    <strong>Automatic frame correction: </strong>
                    {typeof preview === "object" ? (
                      <>
                        Ci = {preview.cI.toLocaleString("en-US", { maximumFractionDigits: 3 })} · Cu = {preview.cU.toLocaleString("en-US", { maximumFractionDigits: 3 })}.{" "}
                        {face.boundary === "heated-same"
                          ? "No heat is transferred to the adjacent tank at the same temperature."
                          : face.frames === "inside"
                            ? `Applied to αi: αic = ${fmt(preview.alphaIc, 1)} kcal/m² h °C.${!bottomInside ? " The average correction for deep tanks is used." : ""}`
                            : face.frames === "outside"
                              ? `Applied to αu: αuc = ${fmtOuter(preview.alphaUc)} kcal/m² h °C. The average correction for deep tanks is used.`
                              : "No frame correction is applied."}
                      </>
                    ) : typeof preview === "string" ? preview : "Loading…"}
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </section>

        <section>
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
            <label>Horizontal fraction<input value={coil.horizontalFraction} onChange={(e) => setCoil({ ...coil, horizontalFraction: num(e.target.value) })} /></label>
            <label>di (mm)<input value={coil.diMm} onChange={(e) => setCoil({ ...coil, diMm: num(e.target.value) })} /></label>
            <label>du (mm)<input value={coil.duMm} onChange={(e) => setCoil({ ...coil, duMm: num(e.target.value) })} /></label>
            {coil.medium !== "oil" && (
              <label>{coil.medium === "steam" ? "Steam saturation temperature (°C)" : "Heating medium temperature (°C)"}<input value={coil.steamTw} onChange={(e) => setCoil({ ...coil, steamTw: num(e.target.value) })} /></label>
            )}
            <label>Oil t1 (°C)<input value={coil.oilT1} onChange={(e) => setCoil({ ...coil, oilT1: num(e.target.value) })} /></label>
            <label>Oil velocity w (m/s)<input value={coil.oilW} onChange={(e) => setCoil({ ...coil, oilW: num(e.target.value) })} /></label>
            <label>Angle-bar spacing s (m)<input value={coil.spacingM} onChange={(e) => setCoil({ ...coil, spacingM: num(e.target.value) })} /></label>
            <label>Wall length (m)<input value={coil.wallLength} onChange={(e) => setCoil({ ...coil, wallLength: num(e.target.value) })} /></label>
            <label>Optional k (kcal/m² h °C)<input value={coil.manualK ?? ""} onChange={(e) => setCoil({ ...coil, manualK: e.target.value ? num(e.target.value) : null })} /></label>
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
                  <input value={coil.externalAlpha1} onChange={(e) => setCoil({ ...coil, externalAlpha1: num(e.target.value) })} />
                </label>
              )}
            </div>
          )}
          {coil.medium !== "external" && <label className="row diameter-option">
            <input type="checkbox" checked={coil.applyDiameter} onChange={(e) => setCoil({ ...coil, applyDiameter: e.target.checked })} />
            Apply Figure 2 diameter correction
          </label>}
        </section>

        <section>
          <h2>Heating-up check</h2>
          <div className="grid">
            <label>Mass M (kg)<input value={mass} onChange={(e) => setMass(e.target.value)} placeholder="Enter a value" /></label>
            <label>Specific heat c (kcal/kg °C)<input value={specificHeat} onChange={(e) => setSpecificHeat(e.target.value)} placeholder="Enter a value" /></label>
            <label>dt/dτ (°C/h)<input value={rate} onChange={(e) => setRate(e.target.value)} /></label>
          </div>
          <p className="muted">Enter the cargo mass and specific heat for the heating-up check.</p>
        </section>

        <div className="row">
          <button type="button" onClick={calculate} disabled={!book || !nom}>Calculate</button>
        </div>
        {error && <div className="error">{error}</div>}

        {result && (
          <section>
            <h2>Heat loss</h2>
            {calculatedInputs !== currentInputs && <p className="warn" role="status">The inputs have changed. Select Calculate to update the results.</p>}
            <p className="totals">Qtot = {fmt(result.qtot, 0)} kcal/h</p>
            <p className="si">{fmt(result.qtot * KCAL_H_TO_W, 0)} W</p>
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
                      <td>{fmt(face.tw, 1)}</td>
                      <td>{fmt(face.dt, 1)}</td>
                      <td>{fmt(face.alphaI, 1)}<div className="si">{fmt(face.alphaI * KCAL_M2_TO_W, 1)} W/m²K</div></td>
                      <td>{fmt(face.cI, 2)}</td>
                      <td>{fmt(face.alphaIc, 1)}</td>
                      <td>{fmtOuter(face.alphaU)}</td>
                      <td>{fmt(face.cU, 2)}</td>
                      <td>{fmtOuter(face.alphaUc)}</td>
                      <td>{fmt(face.k, 2)}</td>
                      <td>{fmt(face.q, 0)}<div className="si">{fmt(face.q * KCAL_H_TO_W, 0)} W</div></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" className="text">Total</th>
                    <td>{fmt(result.faces.reduce((sum, face) => sum + face.area, 0), 1)}</td>
                    <td colSpan={9}></td>
                    <td>{fmt(result.qtot, 0)}<div className="si">{fmt(result.qtot * KCAL_H_TO_W, 0)} W</div></td>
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
                        {face.boundary !== "heated-same" && (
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
            {coilResult.qh != null && <p>{coilResult.external && coilResult.qv == null ? "Calculated heat flux" : "Horizontal coil"} q = {fmt(coilResult.qh, 0)} kcal/m² h <span className="si">{fmt(coilResult.qh * KCAL_M2_TO_W, 0)} W/m²</span></p>}
            {coilResult.qv != null && <p>Vertical coil qv = {fmt(coilResult.qv, 0)} kcal/m² h <span className="si">{fmt(coilResult.qv * KCAL_M2_TO_W, 0)} W/m²</span></p>}
            {coilResult.oil && <p>G = {fmt(coilResult.oil.g, 0)} kg/h · t2 = {fmt(coilResult.oil.t2, 1)} °C · tb = {fmt(coilResult.oil.tb, 1)} °C · αi = {fmt(coilResult.oil.alphaI, 0)} kcal/m² h °C</p>}
            {coilResult.external && <p>α1 = {fmt(coilResult.external.alpha1, 0)} · α2 = {fmt(coilResult.external.alpha2, 1)} · k = {fmt(coilResult.external.k, 1)} kcal/m² h °C · Fe = {fmt(coilResult.external.fe, 2)} m²</p>}
            <div className="table-wrap">
              <table className="readings-table">
                <colgroup><col style={{ width: "10%" }} /><col style={{ width: "30%" }} /><col style={{ width: "13%" }} /><col style={{ width: "12%" }} /><col style={{ width: "17%" }} /><col style={{ width: "18%" }} /></colgroup>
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

        {voyage && result && (
          <section>
            <h2>Voyage and heating-up</h2>
            <p>Voyage Qtot = {fmt(voyage.qtot, 0)} kcal/h · ΔQ = {fmt(result.qtot - voyage.qtot, 0)} kcal/h</p>
            {voyage.faces.filter((face) => face.boundary === "ballast").map((face) => (
              <p className="ballast-note" key={face.id}>
                <strong>{face.name} — adjacent compartment: {boundaryLabel(face)}.</strong>{" "}
                Voyage heat loss Q = {fmt(face.q, 0)} kcal/h; outside temperature = {fmt(face.outsideTemperature, 1)} °C; calculated tw = {fmt(face.tw, 1)} °C; Ci = {face.cI.toLocaleString("en-US", { maximumFractionDigits: 3 })}; Cu = {face.cU.toLocaleString("en-US", { maximumFractionDigits: 3 })}.
              </p>
            ))}
            {heatCheck ? (
              <p>{heatCheck.enough ? "The spare capacity is sufficient for the specified heating-up rate." : "The spare capacity is insufficient for the specified heating-up rate."} M·c·dt/dτ = {fmt(heatCheck.need, 0)} kcal/h.</p>
            ) : <p className="muted">Enter the cargo mass and specific heat for the heating-up check.</p>}
          </section>
        )}

        <section>
          <h2>Figures</h2>
          <div className="row">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={chart === n ? "" : "secondary"} onClick={() => setChart(n)}>Figure {n}</button>)}
          </div>
          <img className="chart" src={`./figures/fig${chart}.png`} alt={`TNO 174 M Figure ${chart}`} />
          <p className="muted">{CHART_DESCRIPTIONS[chart]} Calculations are limited to the ranges covered by the charts. This method does not apply to mineral oil products.</p>
        </section>
      </main>
    </>
  );
}
