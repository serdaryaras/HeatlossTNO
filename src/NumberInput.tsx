import { useState } from "react";
import { num } from "./calc/comparison";

export function NumberInput({ value, onChange, placeholder, empty = "nan" }: {
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder?: string;
  empty?: "nan" | "null" | "zero";
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value != null && Number.isFinite(value) ? String(value) : "");

  return (
    <input
      value={shown}
      placeholder={placeholder}
      onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        if (text.trim() === "") {
          onChange(empty === "null" ? null : empty === "zero" ? 0 : Number.NaN);
          return;
        }
        onChange(num(text));
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
