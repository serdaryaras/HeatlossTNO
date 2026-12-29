# Heat Loss

Static calculator for deep-tank heat loss and heating-coil length, following Netherlands Ship Research Centre TNO Report 174 M (December 1972). The interface is English. Report symbols and technical metric units are primary; SI values are shown beside them.

The site has no server. Chart readings come from digitized Figures 1–5 in `public/data`.

## Local run

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:4173`.

```bash
npm run build
npm run preview
```

## Vercel

| Setting | Value |
| --- | --- |
| Framework Preset | Vite |
| Root Directory | `./` (repository root) |
| Install Command | `npm install` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Node.js | 22.x |

`vercel.json` repeats the Vite build settings.

## Comparison of all cargoes

Define the tank and heating coil once. **Calculate** compares all nine TNO 174 M cargoes, plus crude oil and heavy fuel oil, for the same tank. The TNO cargoes use their own unloading temperatures from Table I by default. The comparison shows heat loss for each surface and the total in kcal/h and kW, together with heating coil lengths where calculable. The highest values across cargoes are highlighted, including ties.

Use **Include heating coil calculation** to show or hide the heating coil inputs and results in both the app and the PDF report. It is disabled by default on initial load and after resetting the app. Heat loss calculations remain available in either state, and the coil-to-bottom distance remains available for bottom conduction.

Optional cargo-specific temperatures, viscosity, thermal conductivity and coil-to-bottom distance are in the Advanced section. Properties entered for one cargo apply only to that cargo. The coil-to-bottom distance applies to the whole tank.

For TNO 174 M cargoes, a surface whose outside temperature is higher than the cargo temperature is assigned zero heat loss for the heating-capacity calculation. Figure 1 does not cover heat flow into the cargo. Incoming heat is not deducted from the losses of other surfaces, and the wall temperature of that surface is shown as undetermined. In the default insulated tank, this applies to the front and rear cofferdams for sodium hydroxide. See `DIGITIZATION.md` for a comparison of all nine TNO cargoes with Table V.

### Default thermal conductivity

The nine TNO cargoes have default thermal conductivity values from external sources. These values are used only for bottom conduction at a viscosity of 1000 cS or higher. Values in W/(m K) are divided by 1.163 to obtain kcal/m h °C. Each default is held constant at its stated reference temperature. The application and PDF report show the reference temperatures and sources. The TNO 8.5 glycerol example retains the report's published conductivity of 0.252 kcal/m h °C as an entered value; clearing that field restores the general default.

| Cargo | Default λ (kcal/m h °C) | Reference temperature | Source |
| --- | ---: | --- | --- |
| Tallow | 0.1634 | 35 °C | [ASHRAE (2006)](https://www.kingson-foodtech.com/files/L3.pdf), melted beef fat |
| Palm oil | 0.1418 | 40 °C | [Hoffmann et al. (2016)](https://hal.science/hal-01455659/) |
| Fatty acids | 0.1290 | 50 °C | [NIST](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=931484), representative value for decanoic acid |
| Glycerol | 0.2451 | 25 °C | [NIST](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=931484) |
| Diethanolamine | 0.1868 | 40 °C | [Shokouhi et al. (2013)](https://www.ijche.com/article_11673.html) |
| Propylene glycol | 0.1720 | 25 °C | [NIST](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=931484) |
| Creosote | 0.1264 | 25 °C | [NIST](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=931484), approximate substitute: quinoline |
| Molasses | 0.2975 | 30 °C | [ASHRAE (2006)](https://www.kingson-foodtech.com/files/L3.pdf) |
| Sodium hydroxide, 35% | 0.5545 | 20 °C | [Riedel (1950)](https://doi.org/10.1002/cite.330220303), interpolated |

### Default specific heat

The heating-up check uses the boiler capacity. Default boiler inputs are 3000 kg/h of steam, 13 bar absolute and 165 °C. Pressure is absolute: saturated steam at 13 bar is about 191.6 °C, so 165 °C is below saturation and the water at those conditions is compressed liquid, not steam. The calculator keeps the entered temperature, reports that it is below saturation, and calculates boiler heat output as dry saturated steam at the entered pressure. The steam is assumed to condense completely, and the condensate leaves as saturated liquid. The heating-up check shows the boiler capacity in kW. The user can enter a different boiler capacity in kW; that entered value is used for spare capacity and the heating-up check. Use calculated capacity restores the value calculated from the steam flow, pressure and temperature. Spare capacity is the boiler heat output minus the voyage heat loss. Heating-up time is mass (kg) × specific heat × (unloading temperature − voyage temperature) / spare capacity. Each cargo uses its own temperature difference. The application and PDF show that time in hours and minutes. All eleven cargoes have default specific heat values. Enter the mass of each cargo in metric tonnes (1 t = 1,000 kg) to perform this check; the calculator converts tonnes to kilograms. Entering a mass copies it to the other cargoes while those masses still match. Any cargo mass can then be changed on its own. The user can override each specific heat; clearing the field restores the default. The application and PDF report show the values, reference temperatures, and sources. These constant values describe sensible heating and do not include latent heat of melting.

| Cargo | Default c (kcal/kg °C) | Reference temperature | Source |
| --- | ---: | --- | --- |
| Tallow | 0.478 | 87.8–126.7 °C | [NOAA CAMEO](https://cameochemicals.noaa.gov/chris/TLO.pdf), liquid tallow |
| Palm oil | 0.480 | 37.2–50 °C | [NOAA CAMEO](https://cameochemicals.noaa.gov/chris/OPM.pdf) |
| Fatty acids | 0.501 | 40 °C | [Shamsetdinov et al.](https://cyberleninka.ru/article/n/termodinamicheskie-i-kaloricheskie-svoystva-oleinovoy-kisloty-v-shirokom-diapazone-davleniy), oleic acid, interpolated |
| Glycerol | 0.595 | 40 °C | [NIST Chemistry WebBook](https://webbook.nist.gov/cgi/cbook.cgi?ID=C56815&Mask=2) |
| Diethanolamine | 0.603 | 40 °C | [NOAA CAMEO](https://cameochemicals.noaa.gov/chris/DEA.pdf), interpolated |
| Propylene glycol | 0.614 | 35 °C | [NOAA CAMEO](https://cameochemicals.noaa.gov/chris/PPG.pdf), interpolated |
| Creosote | 0.400 | 10.6–24.4 °C | [NOAA CAMEO](https://cameochemicals.noaa.gov/chris/CCT.pdf) |
| Molasses | 0.500 | Not stated | [Olbrich (1963)](http://www.biotechnologie-kempe.de/Molasses_OLBRICH.pdf), typical value |
| Sodium hydroxide, 35% | 0.833 | 25 °C | [OxyChem](https://www.oxychem.com/siteassets/documents/chlor-alkali/caustic-soda-handbook.pdf), interpolated |
| Crude oil | 0.481 | 55 °C | [Cragoe correlation](https://doi.org/10.6028/nbs.mp.97) |
| Heavy fuel oil (HFO) | 0.449 | 60 °C | [Cragoe correlation](https://doi.org/10.6028/nbs.mp.97) |

### Crude oil and heavy fuel oil

TNO 174 M excludes mineral oils. Results for crude oil and heavy fuel oil are labeled as approximations.

- Crude oil: [NOAA ADIOS oil library](https://github.com/NOAA-ORR-ERD/OilLibrary/blob/master/oil_library/OilLib), record AD00038, Arabian (1996), from Environment Canada. Density is 862 kg/m³ at about 16 °C (32.5° API); kinematic viscosity is 10 cS at about 40 °C and 3 cS at about 100 °C. Default voyage temperature is 45 °C and default unloading temperature is 55 °C.
- Heavy fuel oil: [NIST SRM 1619b](https://tsapps.nist.gov/srmext/msds/1619b-MSDS.pdf), residual fuel oil No. 6. Density is 1010.1 kg/m³ at 15 °C; kinematic viscosity is 322.9 cS at 40 °C, 151.1 cS at 50 °C and 16.17 cS at 100 °C. Default voyage temperature is 50 °C and default unloading temperature is 60 °C.
- Density is corrected from the published temperature to the cargo temperature using the API MPMS Chapter 11.1 expansion. Specific heat and thermal conductivity are estimated at that temperature with the Cragoe correlations, using the specific gravity at 15 °C in [US Bureau of Standards Miscellaneous Publication 97](https://doi.org/10.6028/nbs.mp.97). Viscosity is interpolated or extrapolated to the film temperature.

Viscosity is interpolated logarithmically between published values and extrapolated beyond them with the ASTM D341 relation. Tank walls use viscosity at the film temperature. Heating coils use viscosity at the coil wall temperature, as specified in TNO 86 M.

Cargo-side heat transfer coefficients use the natural-convection equations of [TNO Report 86 M (1966)](https://publications.tno.nl/publication/34610183/ZHcXu6/heeden-1966-theoretical.pdf). Thermal expansion is estimated using API MPMS Chapter 11.1. The remaining boundary, bottom and frame rules are adapted from TNO 174 M. The application lists the properties, temperature assumptions and sources below the comparison.

## Save and open a project

**Save project** downloads `heat-loss-project.json` with the project name and the entered values and selections: cargo temperatures and properties, masses, tank surfaces, dimensions, heating coil, boiler inputs, boiler capacity override, and whether the heating coil calculation is included. **Open project** reads that file, restores those inputs, and calculates. An incomplete numeric entry is saved and restored, so the file can be opened again. After opening, that field is empty and does not show NaN. An invalid file is rejected and the current inputs are left unchanged.

## PDF report

After calculating, select **Download PDF report** above the comparison. The English PDF includes the ARTI Engineering logo, the project name in the top-right of the header, tank and heating inputs, cargo properties, the comparison for all cargoes, calculated wall temperatures, and voyage and heating-up results. If calculation inputs change, calculate again before downloading the report.

### Prismatic tank dimensions

In **Tank surfaces**, enter the length, width, and height of a prismatic tank in metres. When all three dimensions are valid, the calculator fills the six surface areas: Port and Starboard = length × height, Front and Rear = width × height, and Deck and Bottom = length × width. Areas are rounded to one decimal place. Each area can then be edited with a number or an arithmetic expression. Changing a dimension recalculates all six areas. The PDF report includes the entered dimensions and identifies any manually adjusted areas.

Values entered for the Port bulkhead are copied to the Starboard bulkhead, except the surface name. After the Starboard bulkhead is edited, later Port changes no longer overwrite it. Values entered for the Front bulkhead are copied to the Rear bulkhead in the same way. After the Rear bulkhead is edited, later Front changes no longer overwrite it.

## What the user must enter

The report does not tabulate cargo viscosity versus temperature, conductivity, specific heat, or mass. A bottom face uses viscosity at the film temperature. If no viscosity is entered, the calculator assumes the cargo's Table I viscosity at 40 °C and displays this assumption in the results. Entered viscosity data take precedence. If the entered data do not cover the film temperature, the nearest entered value is used and the results state this assumption. If that viscosity is 1000 cS or higher, the coil-to-bottom distance is required and the calculator uses the cargo's default thermal conductivity unless the user enters another value. The heating-up time needs the cargo mass and uses the default specific heat unless the user enters another value. Spare capacity is boiler heat output minus voyage heat loss. The default boiler is 3000 kg/h at 13 bar absolute and 165 °C. Because 165 °C is below the saturation temperature at 13 bar absolute, about 191.6 °C, the heat output uses dry saturated steam at the entered pressure. Thermal-oil density and specific heat come from the report's Table II, not from the cargo.

TNO 174 M section 8.4 describes external angle bars heated by steam. Figure 5 is read from the heating-medium coefficient `α1` and the cargo-side coefficient `α2`.

See `DIGITIZATION.md` for how Figures 1–5 were read and where the readings stop.

## Heat-transfer coefficients

The results table shows the uncorrected coefficients `αi` and `αu`, the frame factors `Ci` and `Cu`, and the corrected coefficients `αic` and `αuc`. Tables III and VIII of the report list `αuc` for the outside surface; Table IV lists both corrected and uncorrected coefficients.

For a bottom bordering air, the viscosity-dependent fraction is applied to the Figure 1 value of a vertical wall under the same air conditions, as in section 8.1.

## Frame corrections

The calculator determines frame corrections automatically according to TNO 174 M, section 6.5 and chapter 10:

- No frames: `Ci = Cu = 1`.
- Inside frames: the correction is applied to `αi`.
- Outside frames: the correction is applied to `αu`.
- Walls and decks with frames, and all surfaces with outside frames, use the report's average value `C = 1.3`.
- For a bottom with inside frames, `αf` is read from Figure 1 at `(tw + tc) / 2`. Vertical frames are the default; horizontal frames use 50% of that reading. If `αf > αi`, the calculator uses `C = 1 + √(80 · αf · δ) / (αi · s)`. Otherwise it uses `C = 1.3`. If Figure 1 cannot be read at the frame temperature, the calculator uses `C = 1.3` and displays a warning.

## Adjacent ballast tanks

Select **Ballast tank** as the boundary of a surface. For a ballast tank filled with water, enter the ballast water temperature. The calculator takes the wall temperature as this water temperature and uses `αu = 500 kcal/m² h °C`, as in section 8.5, where the ballast water is at 5 °C. An empty ballast tank is treated as an air-bordering surface with `αu = 6.5 kcal/m² h °C` (section 6.3), using the entered air temperature.

## Tank surface areas

Each **Area F (m²)** field accepts a number or an arithmetic expression using `+`, `-`, `*`, `/` and parentheses, for example `54.6` or `25*(1+1.3)`. Press Enter or leave the field to replace the entry with the result rounded to one decimal place. The calculation and PDF report use this rounded value. Invalid expressions display an error.

## Wall temperature

The user enters the outside temperature for each tank surface. The calculator determines the wall temperature `tw` as in the worked examples of TNO 174 M:

| Boundary | Wall temperature |
| --- | --- |
| Air, cofferdam, empty ballast tank | Solve `αi (tc − tw) = 6.5 (tw − ta)`. For a bottom, use the corresponding vertical wall as the reference, as in section 8.1. |
| Seawater | `tw = ts`, the seawater temperature (sections 6.1 and 8.5). |
| Adjacent cargo at a different temperature | `tw` is the average of the cargo temperature and the adjacent compartment temperature (section 6.2). |
| Adjacent tank at the same temperature | `tw = tc`; no heat is transferred. |
| Ballast tank filled with water | `tw` is the entered ballast water temperature (sections 6.2 and 8.5). |

The overall temperature difference is `Δt = tc − outside temperature`.

## Overall heat-transfer coefficient

The overall coefficient uses the frame-corrected coefficients (printed pp. 10–11 and 13):

`k = 1 / (1/αic + 1/αuc)` and `Q = F · k · Δt`.

The report neglects the wall resistance `δ/λ`. For seawater boundaries, `k = αic` (section 6.1, printed p. 11). The bottom rules in section 6.4 change `αi`; the resulting coefficient is then combined with the outside coefficient using the same formula. Each surface's calculation details show this substitution.

Table III (printed p. 19) prints `k = 5.9` for the palm-oil bottom. Its printed coefficients give `1 / (1/11.7 + 1/8.45) = 4.91`. The same row prints `Q = 12,900 kcal/h`, which agrees with `66 × 4.91 × 40 ≈ 12,950 kcal/h`. Using 5.9 would give 15,576 kcal/h. The report does not show a separate calculation leading to 5.9. The calculator follows the stated formula, and the printed total of 64,000 kcal/h is reused in sections 8.2–8.4 and Tables V and IX.
