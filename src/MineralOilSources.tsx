import { CARGO_LABEL } from "./calc/charts";
import { CARGO_TEMPERATURES } from "./calc/comparison";
import { MINERAL_OILS, OIL_SOURCES, type MineralOilId } from "./calc/mineral-oils";

function fmt(v: number, d: number) {
  return v.toLocaleString("en-US", { maximumFractionDigits: d });
}

export function MineralOilSources({ includeCoil = true }: { includeCoil?: boolean }) {
  const oils: MineralOilId[] = ["crude-oil", "hfo"];
  return (
    <section id="mineral-oil-sources">
      <h2>Crude oil and heavy fuel oil: approximate results</h2>
      <p className="warn">TNO Report 174 M excludes mineral oils. Crude oil and heavy fuel oil results are approximations based on reference properties. Actual oils vary by grade and origin; adjust the temperatures and properties in Advanced settings when specific data are available.</p>
      <details className="advanced">
        <summary>Mineral oil properties, sources and calculation method</summary>
        <div className="table-wrap">
          <table className="oil-properties">
            <colgroup><col style={{ width: "24%" }} /><col style={{ width: "12%" }} /><col style={{ width: "10%" }} /><col style={{ width: "13%" }} /><col style={{ width: "14%" }} /><col style={{ width: "15%" }} /><col style={{ width: "12%" }} /></colgroup>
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
                    <th scope="row" className="text">{CARGO_LABEL[id]}<div className="si">{p.dataset}</div><div className="si"><a href={p.source} target="_blank" rel="noreferrer">{p.sourceLabel}</a></div></th>
                    <td>{CARGO_TEMPERATURES[id].unloading}</td>
                    <td>{fmt(p.density, 1)}</td>
                    <td>{fmt(p.specificHeat, 3)}</td>
                    <td>{fmt(p.conductivity, 4)}</td>
                    <td>{p.viscosity.map((v) => <div key={v.t}>{fmt(v.cS, 2)} <span className="si">at {fmt(v.t, 1)}&nbsp;°C</span></div>)}</td>
                    <td>{fmt(p.expansion, 6)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="source-notes">
          <li>Crude oil uses the Arabian (1996) record from Environment Canada in the NOAA ADIOS library: a medium crude oil with a density of 862 kg/m³ at about 16 °C (32.5° API). Heavy fuel oil uses NIST SRM 1619b, a residual fuel oil No. 6, with a density of 1010.1 kg/m³ at 15 °C.</li>
          <li>Specific heat and thermal conductivity are estimated from density using the Cragoe correlations in <a href={OIL_SOURCES.cragoe} target="_blank" rel="noreferrer">US Bureau of Standards Miscellaneous Publication 97 (1929)</a>, at 40 °C for crude oil and 50 °C for heavy fuel oil. The density of the NIST heavy fuel oil is above the specific-gravity range (0.75–0.96) on which the specific-heat correlation was based. Density, specific heat and thermal conductivity are held constant.</li>
          <li>Viscosity is interpolated logarithmically between the published values. Outside that range{includeCoil ? ", including the default steam coil temperature of 120 °C," : ","} it is extrapolated using the viscosity-temperature relation of <a href={OIL_SOURCES.walther} target="_blank" rel="noreferrer">ASTM D341</a>. {includeCoil ? "Tank walls use the film temperature; heating coils use the coil wall temperature, where the oil is less viscous." : "Tank walls use the film temperature."} Viscosity values entered in Advanced settings replace the default viscosity data.</li>
          <li>Thermal expansion is estimated from density using API MPMS Chapter 11.1 (<a href={OIL_SOURCES.api} target="_blank" rel="noreferrer">coefficients</a>).</li>
          <li>Crude oil uses an illustrative default of 30 °C, a minimum carriage and discharge temperature listed for several crude oils in the <a href={OIL_SOURCES.crudeTemperature} target="_blank" rel="noreferrer">Energy Institute HM40 data</a>. Many crude oils, including Arabian Light, do not require heating. Heavy fuel oil uses 45 °C, the minimum pumping temperature cited from DNV rules in the <a href={OIL_SOURCES.hfoTemperature} target="_blank" rel="noreferrer">PAME report on heavy fuel oil</a>. The same default temperatures are used for voyage calculations.</li>
          <li>Cargo-side heat transfer uses the natural-convection equations in <a href={OIL_SOURCES.tno} target="_blank" rel="noreferrer">TNO Report 86 M (1966)</a>: {includeCoil ? "turbulent flow along tank walls, and laminar or turbulent flow around heating coils according to the Rayleigh number." : "turbulent flow along tank walls."} Wall temperatures, bottom heat transfer, ballast water and frame corrections are adapted from TNO 174 M.{includeCoil ? " External angle bars also use Figure 5 from TNO 174 M as an approximation." : ""}</li>
        </ul>
      </details>
    </section>
  );
}
