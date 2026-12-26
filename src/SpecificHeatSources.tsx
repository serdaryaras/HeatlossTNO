import { CARGO_LABEL } from "./calc/charts";
import { CARGOS } from "./calc/comparison";
import { SPECIFIC_HEAT } from "./calc/specific-heat";

export function SpecificHeatSources() {
  return (
    <details className="advanced conductivity-sources specific-heat-sources">
      <summary>Default specific heat values and sources</summary>
      <p className="muted">These constant reference values are used for the heating-up check. Enter a cargo-specific value to override the default. The heating-up calculation covers sensible heat only.</p>
      <div className="table-wrap">
        <table className="conductivity-table">
          <colgroup><col style={{ width: "23%" }} /><col style={{ width: "18%" }} /><col style={{ width: "14%" }} /><col style={{ width: "45%" }} /></colgroup>
          <thead>
            <tr>
              <th scope="col" className="text">Cargo</th>
              <th scope="col">c<span className="unit">kcal/kg °C</span></th>
              <th scope="col">Reference temperature</th>
              <th scope="col" className="text">Source</th>
            </tr>
          </thead>
          <tbody>
            {CARGOS.map((id) => {
              const p = SPECIFIC_HEAT[id];
              return (
                <tr key={id}>
                  <th scope="row" className="text">{CARGO_LABEL[id]}</th>
                  <td>{p.value.toFixed(3)}</td>
                  <td>{p.temperature}</td>
                  <td className="text"><a href={p.source} target="_blank" rel="noreferrer">{p.sourceLabel}</a><div className="si">{p.sourceValue}. {p.note}</div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
