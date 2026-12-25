const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
const brlInput = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const pct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });

const MAX_INTEGER_DIGITS = 15;
const PREFIX = "R$ ";

export function money(v: number): string {
  return brl.format(Math.round(v));
}

export function compact(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return "R$ " + (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi";
  if (a >= 1e3) return "R$ " + Math.round(v / 1e3).toLocaleString("pt-BR") + " mil";
  return "R$ " + Math.round(v).toLocaleString("pt-BR");
}

export function formatPct(v: number): string {
  return pct.format(v);
}

export type BrlParts = {
  empty: boolean;
  integerDigits: string;
  hasDecimal: boolean;
  decimalDigits: string;
};

export type BrlEdit = {
  value: string;
  caret: number;
  amount: number;
};

function digitsAfter(raw: string, index: number): string {
  return raw.slice(index + 1).replace(/\D/g, "");
}

function findDecimalDot(raw: string): number {
  if (raw.includes(",")) return -1;
  const dots: number[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] === ".") dots.push(i);
  }
  if (dots.length !== 1) return -1;
  const index = dots[0] ?? -1;
  if (index < 0) return -1;
  const after = digitsAfter(raw, index);
  // 3 digits: already a thousands group (`40.000`). More than 3: thousands
  // separator plus extra typing (`40.0000` → 400000). 0–2 digits: decimal.
  if (after.length >= 3) return -1;
  return index;
}

function decimalIndex(raw: string): number {
  const comma = raw.lastIndexOf(",");
  if (comma !== -1) return comma;
  return findDecimalDot(raw);
}

export function parseBrlParts(raw: string): BrlParts {
  const sep = decimalIndex(raw);
  const integerRaw = sep === -1 ? raw : raw.slice(0, sep);
  const decimalRaw = sep === -1 ? "" : raw.slice(sep + 1);
  const integerDigits = integerRaw.replace(/\D/g, "").slice(0, MAX_INTEGER_DIGITS);
  const decimalDigits = decimalRaw.replace(/\D/g, "").slice(0, 2);
  const hasDecimal = sep !== -1;
  const empty = integerDigits === "" && decimalDigits === "" && !hasDecimal;
  return { empty, integerDigits, hasDecimal, decimalDigits };
}

function normalizeIntegerDigits(digits: string): string {
  const stripped = digits.replace(/^0+(?=\d)/, "");
  return stripped === "" ? "0" : stripped;
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatBrl(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  return brlInput.format(safe).replace(/\u00a0/g, " ");
}

export function parseBrl(raw: string): number {
  const parts = parseBrlParts(raw);
  if (parts.empty) return 0;
  const integer = normalizeIntegerDigits(parts.integerDigits || "0");
  const fraction = parts.hasDecimal ? parts.decimalDigits || "0" : "0";
  const value = Number.parseFloat(`${integer}.${fraction}`);
  return Number.isFinite(value) ? value : 0;
}

export function formatBrlLive(raw: string): string {
  const parts = parseBrlParts(raw);
  if (parts.empty) return "";
  const integer = groupThousands(normalizeIntegerDigits(parts.integerDigits));
  if (parts.hasDecimal) return `${PREFIX}${integer},${parts.decimalDigits}`;
  return `${PREFIX}${integer}`;
}

export function focusBrl(raw: string): string {
  const amount = parseBrl(raw);
  const cents = Math.round(amount * 100) % 100;
  if (cents === 0) return formatBrlLive(String(Math.round(amount)));
  return formatBrl(amount);
}

export function blurBrl(raw: string): string {
  return formatBrl(parseBrl(raw));
}

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= "0" && char <= "9";
}

function countSignificant(raw: string, caret: number): number {
  const decimalAt = decimalIndex(raw);
  const end = Math.max(0, Math.min(caret, raw.length));
  let count = 0;
  for (let i = 0; i < end; i += 1) {
    const char = raw[i];
    if (isDigit(char)) count += 1;
    else if (i === decimalAt) count += 1;
  }
  return count;
}

function caretFromSignificant(formatted: string, significant: number): number {
  if (formatted === "") return 0;
  if (significant <= 0) {
    const firstDigit = formatted.search(/\d/);
    return firstDigit === -1 ? formatted.length : firstDigit;
  }
  const decimalAt = formatted.includes(",") ? formatted.indexOf(",") : -1;
  let seen = 0;
  for (let i = 0; i < formatted.length; i += 1) {
    const char = formatted[i];
    if (isDigit(char) || i === decimalAt) {
      seen += 1;
      if (seen >= significant) return i + 1;
    }
  }
  return formatted.length;
}

function reconcileSeparatorDeletion(
  previous: string,
  next: string,
  caret: number,
): { raw: string; caret: number } {
  if (previous.length !== next.length + 1) return { raw: next, caret };
  let index = 0;
  while (index < next.length && previous[index] === next[index]) index += 1;
  const deleted = previous[index];
  if (deleted !== ".") return { raw: next, caret };
  let digitIndex = index - 1;
  while (digitIndex >= 0 && !isDigit(previous[digitIndex])) digitIndex -= 1;
  if (digitIndex < 0) return { raw: next, caret };
  return {
    raw: previous.slice(0, digitIndex) + previous.slice(digitIndex + 1),
    caret: digitIndex,
  };
}

export function applyBrlInput(previous: string, next: string, caret: number): BrlEdit {
  const reconciled = reconcileSeparatorDeletion(previous, next, caret);
  const value = formatBrlLive(reconciled.raw);
  const significant = countSignificant(reconciled.raw, reconciled.caret);
  return {
    value,
    caret: caretFromSignificant(value, significant),
    amount: parseBrl(value),
  };
}
