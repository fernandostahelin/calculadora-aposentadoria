import { useEffect, useId, useRef, useState } from "react";

export interface ChartPoint {
  age: number;
  label: string;
  required: number;
  current: number;
}

export function BalanceChart({
  points,
  ceiling,
  retireIndex,
  format,
}: {
  points: ChartPoint[];
  ceiling: number;
  retireIndex: number;
  format: (value: number) => string;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = (width: number, height: number) => {
      const w = Math.max(1, Math.round(width));
      const h = Math.max(1, Math.round(height));
      setSize((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };
    const rect = el.getBoundingClientRect();
    measure(rect.width, rect.height);
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box) return;
      measure(box.width, box.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const safeCeiling = Number.isFinite(ceiling) && ceiling > 0 ? ceiling : 1;
  const plot = size ? layout(points, size.w, size.h, safeCeiling, retireIndex) : null;

  return (
    <figure className="chart-card">
      <div className="chart-frame" ref={frameRef}>
        {plot ? (
          <svg role="img" aria-labelledby={`${titleId} ${descId}`} viewBox={`0 0 ${plot.w} ${plot.h}`}>
            <title id={titleId}>Saldo ao longo do tempo em reais de hoje</title>
            <desc id={descId}>
              Linha contínua do plano necessário e linha tracejada do plano atual. O eixo horizontal é a idade
              {retireIndex > 0 ? " e a linha vertical marca a aposentadoria." : "."}
            </desc>
            {plot.grid.map((tick) => (
              <g key={tick.value}>
                <line className="grid-line" x1={plot.padL} x2={plot.w - plot.padR} y1={tick.y} y2={tick.y} />
                <text className="axis-label" x={plot.padL - 8} y={tick.y} textAnchor="end" dominantBaseline="middle">
                  {format(tick.value)}
                </text>
              </g>
            ))}
            {plot.labels.map((item) => (
              <text key={item.key} className="axis-label" x={item.x} y={plot.h - 8} textAnchor="middle">
                {item.text}
              </text>
            ))}
            {plot.retire ? (
              <g>
                <line className="retire-line" x1={plot.retire.x} x2={plot.retire.x} y1={plot.padT} y2={plot.padT + plot.plotH} />
                <text className="retire-label" x={plot.retire.labelX} y={plot.padT + 14} textAnchor={plot.retire.anchor}>
                  Aposentadoria
                </text>
              </g>
            ) : null}
            <path className="line-required" d={plot.requiredPath} />
            <path className="line-current" d={plot.currentPath} />
          </svg>
        ) : null}
      </div>
      <figcaption>
        <ul className="legend">
          <li>
            <span className="swatch swatch-required" aria-hidden="true" />
            Plano necessário
          </li>
          <li>
            <span className="swatch swatch-current" aria-hidden="true" />
            Plano atual
          </li>
        </ul>
      </figcaption>
    </figure>
  );
}

function layout(points: ChartPoint[], w: number, h: number, ceiling: number, retireIndex: number) {
  const padL = w < 420 ? 76 : 92;
  const padR = 12;
  const padT = 16;
  const padB = 28;
  const plotW = Math.max(1, w - padL - padR);
  const plotH = Math.max(1, h - padT - padB);
  const n = Math.max(1, points.length - 1);
  const xAt = (i: number) => padL + (i / n) * plotW;
  const yAt = (value: number) => padT + (1 - Math.min(Math.max(value, 0), ceiling) / ceiling) * plotH;
  const path = (key: "required" | "current") =>
    points.map((point, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(point[key]).toFixed(1)}`).join(" ");

  const grid = Array.from({ length: 5 }, (_, i) => {
    const value = (ceiling * i) / 4;
    return { value, y: yAt(value) };
  });

  const labeled = points
    .map((point, i) => ({ i, text: point.label, x: xAt(i) }))
    .filter((point) => point.text !== "");
  const labels: { key: string; text: string; x: number }[] = [];
  for (const point of labeled) {
    const prev = labels[labels.length - 1];
    const isLast = point.i === points.length - 1;
    if (!prev || point.x - prev.x >= 36 || isLast) {
      if (prev && isLast && point.x - prev.x < 36 && labels.length > 1) labels.pop();
      labels.push({ key: `${point.i}-${point.text}`, text: point.text, x: point.x });
    }
  }

  let retire: { x: number; labelX: number; anchor: "start" | "end" } | null = null;
  if (retireIndex > 0 && retireIndex < points.length) {
    const x = xAt(retireIndex);
    const nearEnd = x > w - 118;
    retire = { x, labelX: nearEnd ? x - 6 : x + 6, anchor: nearEnd ? "end" : "start" };
  }

  return {
    w,
    h,
    padL,
    padR,
    padT,
    plotH,
    grid,
    labels,
    retire,
    requiredPath: path("required"),
    currentPath: path("current"),
  };
}
