import { CARGO_LABEL } from "./calc/charts";
import { TNO_CONDUCTIVITY, TNO_CONDUCTIVITY_CARGOS } from "./calc/conductivity";

export function ConductivitySources() {
  return (
    <details className="advanced conductivity-sources">
      <summary>Default thermal conductivity values and sources</summary>
      <p className="muted">These constant reference values are used only when the bottom viscosity is 1000 cS or higher. Enter a cargo-specific value to override the default. 1 W/(m K) = 1 / 1.163 kcal/m h °C.</p>
      <div className="table-wrap">
        <table className="conductivity-table">
          <colgroup><col style={{ width: "23%" }} /><col style={{ width: "18%" }} /><col style={{ width: "14%" }} /><col style={{ width: "45%" }} /></colgroup>
          <thead>
            <tr>
              <th scope="col" className="text">Cargo</th>
              <th scope="col">λ<span className="unit">kcal/m h °C</span></th>
              <th scope="col">Reference temperature</th>
              <th scope="col" className="text">Source</th>
            </tr>
          </thead>
          <tbody>
            {TNO_CONDUCTIVITY_CARGOS.map((id) => {
              const p = TNO_CONDUCTIVITY[id];
              return (
                <tr key={id}>
                  <th scope="row" className="text">{CARGO_LABEL[id]}</th>
                  <td>{p.conductivity.toFixed(4)}</td>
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
