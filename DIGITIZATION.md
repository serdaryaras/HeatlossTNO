# Figures 1–5 digitization

Source scan: TNO Report 174 M, PDF pages 1–24. Pages 25–33 are a BP brochure and were not used.

Each figure page was deskewed. Axis ticks were located on the printed scales. Curve ink was followed, ignoring construction lines and labels, and the pixel position was converted with the local axis calibration. Values are linear interpolations between traced points. Readings outside a traced span are refused.

## Scales

- Figure 1: `tw` from 0 to about 55 °C. Sodium hydroxide uses the upper `α` and `q` scales. Other liquids use the lower scales.
- Figure 2: horizontal coils, basis `du = 50 mm`. Only sodium hydroxide is read on the upper scales, as the report states. Glycerol stays on the lower scales. At `tw = 120 °C`, `α ≈ 199.3 kcal/m² h °C` and `q ≈ 15,951 kcal/m² h`.
- Figure 3: vertical coils. Sodium hydroxide and glycerol use the upper scales, as the report states.
- Figure 4: nomogram. From `w`, rise to the `tb` curve, run horizontally to the `di` line, drop to `αi`.
- Figure 5: from `α1` on the bottom-right axis (heating medium, 100–10,000 kcal/m² h °C), rise to the spacing curve `s` (0.3–0.9 m), run horizontally left to the `α2` curve (cargo side, 50–400 kcal/m² h °C), then drop to `k` on the bottom-left axis (10–110 kcal/m² h °C). The small residual tilt of the scan is accounted for by following lines parallel to the central divider.

## Limits

- Figures 2 and 3: `α` curves are traced from 60 to 180 °C. `q` curves are traced from 80 to 160 °C, except Figure 2 sodium hydroxide `q`, which ends at 158 °C. The lowest few pixels of Figure 3 glycerol `q` are obscured by the 80 °C label and were continued smoothly from the adjacent ink.
- Figure 2 glycerol `q` previously covered only 117–142 °C because the trace followed a construction line. It now covers 80–160 °C. Other truncated curves in Figures 2 and 3 were also retraced, and the overlapping lower parts of the Figure 2 palm-oil, tallow and creosote `α` curves were separated.
- On Figure 3, glycerol chart `q` and `α (tw − tc)` differ on the original printed chart. At `tw = 120 °C` and `tc = 40 °C`, the upper scales give `α ≈ 314.5` and chart `q ≈ 31,948`, while `α (tw − tc) ≈ 25,156 kcal/m² h`. Chart `q` is about 27% higher than the calculated value (about 21% of the chart value). The two values agree within a few percent at 160 °C. Both curves follow the printed ink and use the scales specified by the report, so both readings are retained. The coil calculation uses chart `α` and `q = α (tw − tc)`.
- Figure 4 example check: `di = 50 mm`, `w = 1.5 m/s`, `tb = 143.3 °C` reads about 640, while section 8.3 prints 610.
- Figure 5 spacing curves start at about `α1 ≈ 340`. Their upper ends stop about 5 pixels before the line corresponding to `α1 = 10,000`; that short gap is bridged linearly for steam.
- Figure 5 section 8.4 check: `α1 = 10,000`, `α2 = 135`, `s = 0.5 m` gives `k ≈ 55.5`, compared with the printed `k = 56`. With the palm-oil curve reading `α2 ≈ 137.5`, the app gives `k ≈ 56.4`.
- Cargo curves omitted from the figures use the report's adjustment rules (factors on tallow, glycerol, or creosote).
- Palm-oil wall solidification is visible on Figure 1 as a flattening of `q`. No layer thickness is given, so no extra solid-layer model is added beyond the traced curve.

## Figure 1 coefficient correction

The Figure 1 `α` curves were retraced against the original scan (printed p. 12, PDF p. 10). Several previous traces lay above or to the right of the printed ink. The revised readings account for the measured temperature ticks and the slight tilt of the horizontal axes. The upper part of the sodium-hydroxide curve had followed the glycerol curve; it now follows the sodium-hydroxide curve to 25 °C. The molasses curve now ends at its cargo temperature of 40 °C. Tallow, creosote and sodium hydroxide now include a reading at 0 °C.
