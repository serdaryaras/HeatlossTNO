export type AreaResult = { value: number; error?: never } | { value?: never; error: string };

const INVALID = "Invalid area. Enter a number or a calculation using +, -, *, / and parentheses, for example 25*(1+1.3).";

export function evaluateArea(text: string): AreaResult {
  const source = text.trim();
  if (!source) return { error: "Enter an area or an arithmetic expression." };
  if (source.length > 500) return { error: "The area calculation is too long." };

  try {
    const tokens: string[] = [];
    const pattern = /\s*(?:(\d{1,3}(?:,\d{3})+(?:\.\d*)?|\d+(?:\.\d*)?|\.\d+)|([+\-*/()]))/gy;
    let index = 0;
    while (index < source.length) {
      pattern.lastIndex = index;
      const match = pattern.exec(source);
      if (!match) throw new Error(INVALID);
      tokens.push(match[1] !== undefined ? match[1].replace(/,/g, "") : match[2]);
      index = pattern.lastIndex;
    }

    let pos = 0;
    let depth = 0;

    const primary = (): number => {
      const token = tokens[pos++];
      if (token === "(") {
        if (++depth > 50) throw new Error("The area calculation has too many nested parentheses.");
        const value = expression();
        if (tokens[pos++] !== ")") throw new Error(INVALID);
        depth--;
        return value;
      }
      if (token !== undefined && /^(?:\d|\.)/.test(token)) return Number(token);
      throw new Error(INVALID);
    };

    const unary = (): number => {
      if (tokens[pos] === "+" || tokens[pos] === "-") {
        let sign = 1;
        while (tokens[pos] === "+" || tokens[pos] === "-") {
          if (tokens[pos++] === "-") sign = -sign;
        }
        return sign * primary();
      }
      return primary();
    };

    const term = (): number => {
      let value = unary();
      while (tokens[pos] === "*" || tokens[pos] === "/") {
        const operator = tokens[pos++];
        const right = unary();
        if (operator === "/" && right === 0) throw new Error("Cannot divide by zero. Correct the area calculation.");
        value = operator === "*" ? value * right : value / right;
      }
      return value;
    };

    const expression = (): number => {
      let value = term();
      while (tokens[pos] === "+" || tokens[pos] === "-") {
        const operator = tokens[pos++];
        const right = term();
        value = operator === "+" ? value + right : value - right;
      }
      return value;
    };

    const value = expression();
    if (pos !== tokens.length) throw new Error(INVALID);
    if (!Number.isFinite(value)) throw new Error("The calculated area is too large.");
    if (value < 0) throw new Error("Area cannot be negative.");

    // Round the decimal representation to one decimal place.
    const [mantissa, exponent = "0"] = value.toString().split("e");
    const shifted = Number(`${mantissa}e${Number(exponent) + 1}`);
    const rounded = Number(`${Math.round(shifted)}e-1`);
    if (!Number.isFinite(rounded)) throw new Error("The calculated area is too large.");
    return { value: rounded === 0 ? 0 : rounded };
  } catch (error) {
    return { error: error instanceof Error ? error.message : INVALID };
  }
}
