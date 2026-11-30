"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { dayCount } from "@/lib/body";
import { formatTick, niceTicks } from "@/lib/chart";
import { fromIsoDate } from "@/lib/dates";
import { useWidth } from "./useWidth";

const PLOT_HEIGHT = 150;
const AXIS_BAND = 22;
const TOP = 12;
const LEFT = 34;
const RIGHT = 10;

export interface LinePoint {
  date: string;
  value: number;
  /** Shown in the readout when this point is tapped. */
  detail?: string;
}

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const longFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** One series over time: dots joined by a line, in `color`. Tap (or arrow keys) to read a point. */
export function LineChart({ points, color, unit, summary, title, testId }: { points: LinePoint[]; color: string; unit: string; summary: ReactNode; title: string; testId: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [selected, setSelected] = useState<number | null>(null);
  const first = points[0]?.date;
  const last = points.at(-1)?.date;
  const days = first && last ? dayCount(first, last) : 1;
  const plotW = Math.max(1, width - LEFT - RIGHT);
  const x = (date: string) => (points.length === 1 ? LEFT + plotW / 2 : LEFT + ((dayCount(first!, date) - 1) / Math.max(1, days - 1)) * plotW);
  const values = points.map((p) => p.value);
  const ticks = values.length ? niceTicks(Math.min(...values) * 0.97, Math.max(...values) * 1.03, 3) : [];
  const lo = ticks[0] ?? 0;
  const hi = ticks.at(-1) ?? 1;
  const y = (v: number) => TOP + PLOT_HEIGHT - ((v - lo) / (hi - lo || 1)) * PLOT_HEIGHT;
  const sel = selected != null ? points[selected] : null;

  const pick = (clientX: number, el: Element) => {
    if (!points.length) return;
    const px = clientX - el.getBoundingClientRect().left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i;
    });
    setSelected((cur) => (cur === best ? null : best));
  };
  const onKey = (e: KeyboardEvent) => {
    if (!points.length || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const d = e.key === "ArrowLeft" ? -1 : 1;
    setSelected((cur) => Math.min(points.length - 1, Math.max(0, (cur ?? points.length) + d)));
  };

  return (
    <div data-testid={testId}>
      <div className="mb-2 flex min-h-11 items-center" aria-live="polite">
        {sel ? (
          <p>
            <span className="text-[17px] font-semibold" data-testid={`${testId}-readout`}>
              {Number(sel.value.toFixed(1))} {unit}
            </span>
            <span className="block text-[13px] text-label-2">
              {longFmt.format(fromIsoDate(sel.date))}
              {sel.detail && ` · ${sel.detail}`}
            </span>
          </p>
        ) : (
          <div className="min-w-0 flex-1">{summary}</div>
        )}
      </div>
      <div
        ref={ref}
        role="img"
        aria-label={`${title}. Use the arrow keys to read each point.`}
        tabIndex={0}
        onKeyDown={onKey}
        className="touch-pan-y select-none outline-none focus-visible:ring-2 focus-visible:ring-brand"
        style={{ height: TOP + PLOT_HEIGHT + AXIS_BAND }}
      >
        {width > 0 && points.length > 0 && (
          <svg width={width} height={TOP + PLOT_HEIGHT + AXIS_BAND} onPointerDown={(e) => pick(e.clientX, e.currentTarget)} className="block">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={LEFT} x2={width - RIGHT} y1={y(t)} y2={y(t)} stroke="var(--color-separator)" strokeWidth={1} />
                <text x={LEFT - 6} y={y(t) + 3.5} textAnchor="end" className="tabular fill-label-3 text-[10px]">
                  {formatTick(t)}
                </text>
              </g>
            ))}
            {first && (
              <text x={x(first)} y={TOP + PLOT_HEIGHT + 16} textAnchor={points.length === 1 ? "middle" : "start"} className="tabular fill-label-3 text-[10px]">
                {dayFmt.format(fromIsoDate(first))}
              </text>
            )}
            {last && last !== first && (
              <text x={x(last)} y={TOP + PLOT_HEIGHT + 16} textAnchor="end" className="tabular fill-label-3 text-[10px]">
                {dayFmt.format(fromIsoDate(last))}
              </text>
            )}
            {sel && <line x1={x(sel.date)} x2={x(sel.date)} y1={TOP} y2={TOP + PLOT_HEIGHT} stroke="var(--color-label)" strokeOpacity={0.35} strokeWidth={1} />}
            {points.length > 1 && (
              <polyline points={points.map((p) => `${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ")} fill="none" style={{ stroke: color }} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            )}
            {points.map((p, i) => (
              <circle key={`${p.date}-${i}`} cx={x(p.date)} cy={y(p.value)} r={p === sel ? 5.5 : 4} style={{ fill: color }} stroke="var(--color-surface)" strokeWidth={2} data-testid="line-dot" />
            ))}
          </svg>
        )}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {points.map((p, i) => (
            <tr key={`${p.date}-${i}`}>
              <th scope="row">{longFmt.format(fromIsoDate(p.date))}</th>
              <td>
                {Number(p.value.toFixed(1))} {unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
