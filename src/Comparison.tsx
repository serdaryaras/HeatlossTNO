import type { ReactNode } from "react";
import { isMineralOil } from "./calc/mineral-oils";
import { CARGO_LABEL, KCAL_H_TO_W, type CargoId } from "./calc/charts";
import { boundaryLabel } from "./calc/method";
import { CARGO_TEMPERATURES, type Comparison as ComparisonData } from "./calc/comparison";

function fmt(value: number, digits = 1): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

function highest(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (!valid.length) return null;
  const max = Math.max(...valid);
  return max > 0 ? max : null;
}

function isHighest(value: number | null, max: number | null): boolean {
  return value !== null && max !== null && Math.abs(value - max) <= 1e-8 * Math.max(1, Math.abs(max));
}

function HeatCell({ value, max }: { value: number | null; max: number | null }) {
  if (value === null) return <td className="unavailable">Unavailable</td>;
  const high = isHighest(value, max);
  return (
    <td className={high ? "highest" : undefined}>
      <div>{fmt(value, 0)} kcal/h</div>
      <div className="comparison-si">{fmt(value * KCAL_H_TO_W / 1000, 2)} kW</div>
      {high && <div className="highest-label">Highest</div>}
    </td>
  );
}

export function Comparison({ comparison, stale, actions }: { comparison: ComparisonData; stale: boolean; actions?: ReactNode }) {
  const includeCoil = comparison.includeCoil !== false;
  const rows = comparison.cargoes;
  const totalMax = highest(rows.map((row) => row.loss?.qtot ?? null));
  const coilMax = highest(rows.map((row) => row.coil?.length ?? null));
  const winners = (values: (number | null)[], max: number | null): CargoId[] =>
    rows.filter((_, i) => isHighest(values[i], max)).map((row) => row.cargo);
  const heatWinners = winners(rows.map((row) => row.loss?.qtot ?? null), totalMax);
  const coilWinners = winners(rows.map((row) => row.coil?.length ?? null), coilMax);
  const incomplete = rows.filter((row) => !row.loss);
  const issues = rows.flatMap((row) => {
    const list: string[] = [];
    const grouped = new Map<string, string[]>();
    row.surfaces.forEach((surface, index) => {
      if ("error" in surface) {
        const names = grouped.get(surface.error) ?? [];
        names.push(comparison.faces[index].name);
        grouped.set(surface.error, names);
      }
    });
    for (const [error, names] of grouped) list.push(`${names.join(", ")}: ${error}`);
    if (includeCoil && row.coilError) list.push(`Heating coil: ${row.coilError}`);
    return list.length ? [{ cargo: row.cargo, list }] : [];
  });
  const medium = comparison.medium === "steam" ? "Steam" : comparison.medium === "oil" ? "Thermal oil" : "External angle bars";

  return (
    <section id="cargo-comparison">
      <div className="comparison-heading"><h2>Comparison of all cargoes</h2>{actions}</div>
      {stale && <p className="warn" role="status">The inputs have changed. Select Calculate to update the results.</p>}
      <p className="muted">{includeCoil
        ? `All eleven cargoes are calculated for the same tank and heating coil. Heating medium: ${medium}. Highlighted cells show the highest value among the cargoes for each surface, the total heat loss, and the heating coil length. Tied values are all highlighted.`
        : "All eleven cargoes are calculated for the same tank. Highlighted cells show the highest value among the cargoes for each surface and the total heat loss. Tied values are all highlighted."}</p>
      <div className={`comparison-summary${includeCoil ? "" : " without-coil"}`}>
        {heatWinners.length > 0 && totalMax !== null && (
          <div><strong>Highest total heat loss: {heatWinners.map((id) => CARGO_LABEL[id]).join(", ")}</strong><div>{fmt(totalMax, 0)} kcal/h · {fmt(totalMax * KCAL_H_TO_W / 1000, 2)} kW</div></div>
        )}
        {includeCoil && coilWinners.length > 0 && coilMax !== null && (
          <div><strong>Longest heating coil: {coilWinners.map((id) => CARGO_LABEL[id]).join(", ")}</strong><div>{fmt(coilMax, 1)} m</div></div>
        )}
      </div>
      {incomplete.length > 0 && (
        <p className="warn">The total heat loss could not be calculated for {incomplete.map((row) => CARGO_LABEL[row.cargo]).join(", ")}. The highest values are based on the available results. See the unavailable calculations below.</p>
      )}
      <h3 className="overview-heading">{includeCoil ? "Total heat loss and heating coil length" : "Total heat loss"}</h3>
      <div className="table-wrap overview-wrap">
        <table className={`overview-table${includeCoil ? "" : " without-coil"}`}>
          <colgroup>{includeCoil ? <><col style={{ width: "36%" }} /><col style={{ width: "38%" }} /><col style={{ width: "26%" }} /></> : <><col style={{ width: "50%" }} /><col style={{ width: "50%" }} /></>}</colgroup>
          <thead>
            <tr>
              <th scope="col" className="text">Cargo</th>
              <th scope="col">Total heat loss</th>
              {includeCoil && <th scope="col">Heating coil length</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.cargo}>
                <th scope="row" className="text">{CARGO_LABEL[row.cargo]}{isMineralOil(row.cargo) && <span className="si overview-approx">Approximate</span>}</th>
                <td>{row.loss ? <><span className="overview-value">{fmt(row.loss.qtot * KCAL_H_TO_W / 1000, 2)} kW</span><span className="si overview-secondary">{fmt(row.loss.qtot, 0)} kcal/h</span></> : <span className="muted">Unavailable</span>}</td>
                {includeCoil && <td>{row.coil ? <span className="overview-value">{fmt(row.coil.length, 1)} m</span> : <span className="muted">Unavailable</span>}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {issues.length > 0 && (
        <details className="comparison-issues">
          <summary>Unavailable calculations ({issues.length} {issues.length === 1 ? "cargo" : "cargoes"})</summary>
          <ul>
            {issues.map(({ cargo, list }) => (
              <li key={cargo}><strong>{CARGO_LABEL[cargo]}</strong><ul>{list.map((item, index) => <li key={index}>{item}</li>)}</ul></li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export function SurfaceComparison({ comparison, stale }: { comparison: ComparisonData; stale: boolean }) {
  const includeCoil = comparison.includeCoil !== false;
  const rows = comparison.cargoes;
  const surfaceValues = comparison.faces.map((_, index) => rows.map((row) => {
    const surface = row.surfaces[index];
    return surface && !("error" in surface) ? surface.q : null;
  }));
  const surfaceMax = surfaceValues.map(highest);
  const totalMax = highest(rows.map((row) => row.loss?.qtot ?? null));
  const coilMax = highest(rows.map((row) => row.coil?.length ?? null));

  return (
    <section id="surface-comparison">
      <h2>Heat loss through each surface</h2>
      {stale && <p className="warn" role="status">The inputs have changed. Select Calculate to update the results.</p>}
      <div className="table-wrap">
        <table className="comparison-table" style={{ minWidth: 150 + (comparison.faces.length + (includeCoil ? 2 : 1)) * 124 }}>
          <colgroup>
            <col style={{ width: 150 }} />
            {comparison.faces.map((face) => <col key={face.id} />)}
            <col />{includeCoil && <col />}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="text">Cargo</th>
              {comparison.faces.map((face) => (
                <th scope="col" key={face.id}>
                  {face.name}
                  <span className={face.boundary === "ballast" ? "ballast-label unit" : "unit"}>{boundaryLabel(face)}</span>
                  <span className="unit">{fmt(face.area, 1)} m²</span>
                </th>
              ))}
              <th scope="col">Total heat loss</th>
              {includeCoil && <th scope="col">Heating coil length<span className="unit">m</span></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.cargo}>
                <th scope="row" className="text">
                  {CARGO_LABEL[row.cargo]}
                  {isMineralOil(row.cargo) && <div className="approx-label">Approximate</div>}
                  <div className="si">{Number.isFinite(row.tc) ? `${fmt(row.tc, row.tc % 1 === 0 ? 0 : 1)} °C` : "Temperature missing"}{Number.isFinite(row.tc) && row.tc !== CARGO_TEMPERATURES[row.cargo].unloading ? " (custom)" : ""}</div>
                </th>
                {row.surfaces.map((surface, index) => (
                  <HeatCell key={comparison.faces[index].id} value={"error" in surface ? null : surface.q} max={surfaceMax[index]} />
                ))}
                <HeatCell value={row.loss?.qtot ?? null} max={totalMax} />
                {includeCoil && <td className={isHighest(row.coil?.length ?? null, coilMax) ? "highest" : !row.coil ? "unavailable" : undefined}>
                  {row.coil ? <>{fmt(row.coil.length, 1)} m{isHighest(row.coil.length, coilMax) && <div className="highest-label">Highest</div>}</> : "Unavailable"}
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">The temperature below each cargo name is its unloading temperature.</p>
      {rows.some((row) => row.surfaces.some((surface) => !("error" in surface) && surface.wallTemperatureUnknown)) && (
        <p className="muted">
          {rows.filter((row) => row.surfaces.some((surface) => !("error" in surface) && surface.wallTemperatureUnknown)).map((row) => CARGO_LABEL[row.cargo]).join(", ")}: one or more adjacent spaces are warmer than the cargo. Figure 1 does not cover heat flow into the cargo. These surfaces contribute zero heat loss to the heating-capacity calculation, and heat entering the tank is not deducted.
        </p>
      )}
    </section>
  );
}
