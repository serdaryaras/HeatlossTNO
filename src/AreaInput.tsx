import { useId, useState } from "react";
import { evaluateArea } from "./calc/area";

export function AreaInput({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");

  function commit() {
    if (draft === null) return;
    const result = evaluateArea(draft);
    if (result.error !== undefined) {
      setError(result.error);
      onChange(NaN);
      return;
    }
    setError("");
    onChange(result.value);
    setDraft(null);
  }

  return (
    <div className="area-field">
      <label>Area F (m²)
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={draft ?? (Number.isFinite(value) ? value.toFixed(1) : "")}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            const text = e.target.value;
            setDraft(text);
            setError("");
            const result = evaluateArea(text);
            onChange(result.error === undefined ? result.value : NaN);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
        />
      </label>
      {error && <div id={`${id}-error`} className="area-error" role="alert">{error}</div>}
    </div>
  );
}
