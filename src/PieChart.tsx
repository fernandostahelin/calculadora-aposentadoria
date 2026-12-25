import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  PIE_COLORS,
  activeSlices,
  donutSlicePath,
  dragBoundary,
  pointerPercent,
  polar,
  snapToIntegers,
} from "./pie.ts";

export interface PieItem {
  id: string;
  label: string;
  weight: number;
  color: string;
}

function formatWeight(weight: number): string {
  const rounded = Math.round(weight * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(".", ",");
}

export function PieChart({
  items,
  selectedId,
  onSelect,
  onChange,
}: {
  items: PieItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onChange: (weights: { id: string; weight: number }[]) => void;
}) {
  const titleId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ leftIndex: number; weights: number[]; ids: string[] } | null>(null);
  const [dragging, setDragging] = useState(false);
  const slices = activeSlices(items);
  const cx = 120;
  const cy = 120;
  const outer = 92;
  const inner = 52;

  const commit = (ids: string[], weights: number[]) => {
    onChange(ids.map((id, index) => ({ id, weight: weights[index] ?? 0 })));
  };

  const readPointer = (event: ReactPointerEvent<SVGSVGElement> | PointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 240;
    const y = ((event.clientY - rect.top) / rect.height) * 240;
    return pointerPercent(cx, cy, x, y);
  };

  const startDrag = (leftIndex: number, event: ReactPointerEvent<SVGCircleElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.preventDefault();
    event.stopPropagation();
    const live = items.filter((item) => item.weight > 0);
    const snapped = snapToIntegers(live.map((item) => item.weight));
    dragRef.current = { leftIndex, weights: snapped, ids: live.map((item) => item.id) };
    setDragging(true);
    svgRef.current?.setPointerCapture(event.pointerId);
    commit(live.map((item) => item.id), snapped);
  };

  const moveDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const next = dragBoundary(drag.weights, drag.leftIndex, readPointer(event));
    drag.weights = next;
    commit(drag.ids, next);
  };

  const endDrag = () => {
    dragRef.current = null;
    setDragging(false);
  };

  const nudge = (leftIndex: number, delta: number) => {
    const live = items.filter((item) => item.weight > 0);
    const snapped = snapToIntegers(live.map((item) => item.weight));
    const right = (leftIndex + 1) % snapped.length;
    const pair = snapped[leftIndex] + snapped[right];
    const left = Math.min(pair, Math.max(0, snapped[leftIndex] + delta));
    const next = snapped.map((value, index) => {
      if (index === leftIndex) return left;
      if (index === right) return pair - left;
      return value;
    });
    commit(
      live.map((item) => item.id),
      next,
    );
  };

  return (
    <figure className="pie-card">
      <svg
        ref={svgRef}
        className={dragging ? "pie-svg pie-svg-drag" : "pie-svg"}
        viewBox="0 0 240 240"
        role="img"
        aria-labelledby={titleId}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <title id={titleId}>Divisão da carteira por tipo de investimento</title>
        {slices.length === 0 ? (
          <text x={cx} y={cy} textAnchor="middle" className="pie-empty">
            Sem fatias
          </text>
        ) : (
          slices.map((slice) => {
            const item = items.find((row) => row.id === slice.id);
            const mid = (slice.start + slice.end) / 2;
            const labelAt = polar(cx, cy, (inner + outer) / 2, mid);
            const shown = Math.round(item?.weight ?? slice.weight);
            const showLabel = slice.weight >= 10;
            return (
              <g key={slice.id}>
                <path
                  d={donutSlicePath(cx, cy, inner, outer, slice.start, slice.end)}
                  fill={item?.color ?? PIE_COLORS[0]}
                  className={selectedId === slice.id ? "pie-slice pie-slice-on" : "pie-slice"}
                  tabIndex={0}
                  role="button"
                  aria-label={`${item?.label ?? slice.id}: ${shown}%`}
                  onClick={() => onSelect(slice.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(slice.id);
                    }
                  }}
                />
                {showLabel ? (
                  <text className="pie-label" x={labelAt.x} y={labelAt.y} textAnchor="middle" dominantBaseline="middle">
                    {`${shown}%`}
                  </text>
                ) : null}
              </g>
            );
          })
        )}
        <circle cx={cx} cy={cy} r={inner - 2} className="pie-hole" />
        <text x={cx} y={cy - 6} textAnchor="middle" className="pie-center-value">
          100%
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" className="pie-center-label">
          da carteira
        </text>
        {slices.length > 1
          ? slices.map((slice, index) => {
              const handle = polar(cx, cy, outer + 2, slice.end);
              const left = items.find((row) => row.id === slice.id);
              const right = items.find((row) => row.id === slices[(index + 1) % slices.length]?.id);
              return (
                <g key={`h-${slice.id}`}>
                  <circle
                    className="pie-handle-hit"
                    cx={handle.x}
                    cy={handle.y}
                    r={16}
                    onPointerDown={(event) => startDrag(index, event)}
                  />
                  <circle
                    className="pie-handle"
                    cx={handle.x}
                    cy={handle.y}
                    r={8}
                    tabIndex={0}
                    role="slider"
                    aria-label={`Ajustar a divisão entre ${left?.label ?? "fatia"} e ${right?.label ?? "fatia"}`}
                    aria-valuemin={0}
                    aria-valuemax={Math.round(slice.weight + (slices[(index + 1) % slices.length]?.weight ?? 0))}
                    aria-valuenow={Math.round(slice.weight)}
                    onPointerDown={(event) => startDrag(index, event)}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowRight" || event.key === "ArrowUp") {
                        event.preventDefault();
                        nudge(index, 1);
                      } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
                        event.preventDefault();
                        nudge(index, -1);
                      }
                    }}
                  />
                </g>
              );
            })
          : null}
      </svg>
      <figcaption className="pie-hint">
        Arraste as alças na borda da pizza para redistribuir as fatias, ou digite os percentuais.
      </figcaption>
      <ul className="pie-legend">
        {items
          .filter((item) => item.weight > 0)
          .map((item) => (
            <li key={item.id}>
              <button type="button" className={selectedId === item.id ? "pie-legend-btn pie-legend-on" : "pie-legend-btn"} onClick={() => onSelect(item.id)}>
                <span className="pie-swatch" style={{ background: item.color }} aria-hidden="true" />
                <span>{item.label}</span>
                <span className="pie-legend-pct">{`${formatWeight(item.weight)}%`}</span>
              </button>
            </li>
          ))}
      </ul>
    </figure>
  );
}
