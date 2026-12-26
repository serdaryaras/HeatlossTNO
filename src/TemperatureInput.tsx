import { useId, useState } from "react";

function parseTemperature(text: string): number {
  const normalized = text.trim().replace(/−/g, "-");
  if (!/^[+-]?(?:(?:\d+(?:\.\d*)?)|(?:\.\d+))(?:e[+-]?\d+)?$/i.test(normalized)) return NaN;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : NaN;
}

export function TemperatureInput({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const showError = touched && !Number.isFinite(value);

  return (
    <label className="field-temperature">
      <span id={`${id}-label`}>{label}</span>
      <input
        type="text"
        autoComplete="off"
        spellCheck={false}
        aria-labelledby={`${id}-label`}
        value={draft ?? (Number.isFinite(value) ? String(value) : "")}
        aria-invalid={showError ? true : undefined}
        aria-describedby={showError ? `${id}-error` : undefined}
        onChange={(e) => {
          const text = e.target.value;
          setDraft(text);
          setTouched(false);
          onChange(parseTemperature(text));
        }}
        onBlur={() => setTouched(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter") setTouched(true);
        }}
      />
      {showError && (
        <span id={`${id}-error`} className="area-error" role="alert">Enter a valid temperature in °C, for example 10 or -5.</span>
      )}
    </label>
  );
}
