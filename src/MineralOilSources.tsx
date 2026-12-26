import { CARGO_LABEL } from "./calc/charts";
import { CARGO_TEMPERATURES } from "./calc/comparison";
import { defaultMineralViscosity, MINERAL_OILS, OIL_SOURCES, type MineralOilId } from "./calc/mineral-oils";

function fmt(v: number, d: number) {
  return v.toLocaleString("en-US", { maximumFractionDigits: d });
}

export function MineralOilSources() {
  const oils: MineralOilId[] = ["crude-oil", "hfo"];
  return (
    <section id="mineral-oil-sources">
      <h2>Crude oil and heavy fuel oil: approximate results</h2>
      <p className="warn">TNO Report 174 M excludes mineral oils. Crude oil and heavy fuel oil results are approximations based on reference properties. Actual oils vary by grade and origin; adjust the temperatures and properties in Advanced settings when specific data are available.</p>
      <details className="advanced">
        <summary>Mineral oil properties, sources and calculation method</summary>
        <div className="table-wrap">
          <table className="oil-properties">
            <thead>
              <tr>
                <th scope="col" className="text">Oil and source</th>
                <th scope="col">Default temperature<span className="unit">°C</span></th>
                <th scope="col">Density<span className="unit">kg/m³</span></th>
                <th scope="col">Specific heat<span className="unit">kcal/kg °C</span></th>
                <th scope="col">Thermal conductivity<span className="unit">kcal/m h °C</span></th>
                <th scope="col">Kinematic viscosity<span className="unit">cS</span></th>
                <th scope="col">Thermal expansion<span className="unit">1/°C</span></th>
              </tr>
            </thead>
            <tbody>
              {oils.map((id) => {
                const p = MINERAL_OILS[id];
                return (
                  <tr key={id}>
                    <th scope="row" className="text">{CARGO_LABEL[id]}<div className="si"><a href={p.source} target="_blank" rel="noreferrer">{p.sourceLabel}</a></div></th>
                    <td>{CARGO_TEMPERATURES[id].unloading}</td>
                    <td>{fmt(p.density, 1)}</td>
                    <td>{fmt(p.specificHeat, 3)}</td>
                    <td>{fmt(p.conductivity, 4)}</td>
                    <td>{fmt(defaultMineralViscosity(id), 2)}<div className="si">at {fmt(p.referenceTemperature, 1)} °C</div></td>
                    <td>{fmt(p.expansion, 6)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="source-notes">
          <li>Properties are converted from the NOAA reference tables. The NOAA crude oil entry represents a light crude oil; heavy fuel oil is represented by fuel oil No. 6. Density, specific heat and thermal conductivity are held constant. Crude oil viscosity is interpolated between the NOAA values; outside the tabulated range, and for the single heavy fuel oil value, the nearest reference viscosity is used.</li>
          <li>Thermal expansion is estimated from density using API MPMS Chapter 11.1 (<a href={OIL_SOURCES.api} target="_blank" rel="noreferrer">coefficients</a>).</li>
          <li>Crude oil uses an illustrative default of 30 °C, a minimum carriage and discharge temperature listed for several crude oils in the <a href={OIL_SOURCES.crudeTemperature} target="_blank" rel="noreferrer">Energy Institute HM40 data</a>. Many light crude oils do not require heating. Heavy fuel oil uses 45 °C, the minimum pumping temperature cited from DNV rules in the <a href={OIL_SOURCES.hfoTemperature} target="_blank" rel="noreferrer">PAME report on heavy fuel oil</a>. The same default temperatures are used for voyage calculations.</li>
          <li>Cargo-side heat transfer uses the natural-convection equations in <a href={OIL_SOURCES.tno} target="_blank" rel="noreferrer">TNO Report 86 M (1966)</a>: turbulent flow along tank walls, and laminar or turbulent flow around heating coils according to the Rayleigh number. Wall temperatures, bottom heat transfer, ballast water and frame corrections are adapted from TNO 174 M. External angle bars also use Figure 5 from TNO 174 M as an approximation.</li>
        </ul>
      </details>
    </section>
  );
}
