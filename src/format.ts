const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
const pct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });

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
