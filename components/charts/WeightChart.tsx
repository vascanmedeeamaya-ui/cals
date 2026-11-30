"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { dayCount, trendOn, type TrendPoint } from "@/lib/body";
import { formatTick, niceTicks } from "@/lib/chart";
import { addDays, fromIsoDate } from "@/lib/dates";
import { useWidth } from "./useWidth";

const PLOT_HEIGHT = 180;
const AXIS_BAND = 22;
const TOP = 10;
const LEFT = 30; // room for the kg labels
const RIGHT = 10;
const INK = "var(--color-label)";
const DOT = "#9a95a0"; // a quiet gray: each weigh-in, under the trend

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
const axisFmt = (days: number) => new Intl.DateTimeFormat("en-GB", days <= 7 ? { weekday: "narrow" } : days <= 120 ? { day: "numeric", month: "short" } : { month: "short" });

/**
 * Each weigh-in as a gray dot and the smoothed trend as an ink line. Tap (or use the
 * arrow keys) to read a weigh-in and the trend on that day.
 */
export function WeightChart({ series, from, to, summary, testId = "weight-chart" }: { series: TrendPoint[]; from: string; to: string; summary: ReactNode; testId?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [selected, setSelected] = useState<number | null>(null);

  const inRange = series.filter((p) => p.date >= from && p.date <= to);
  // Start the line at the range's left edge when there's history before it.
  const startTrend = trendOn(series, addDays(from, -1));
  const leadIn = startTrend != null && inRange.length > 0 && inRange[0].date > from;
  const linePoints = [...(leadIn ? [{ date: from, trend: startTrend }] : []), ...inRange.map((p) => ({ date: p.date, trend: p.trend }))];

  const days = dayCount(from, to);
  const plotW = Math.max(1, width - LEFT - RIGHT);
  const x = (date: string) => LEFT + ((dayCount(from, date) - 1) / Math.max(1, days - 1)) * plotW;
  const ys = [...inRange.flatMap((p) => [p.kg, p.trend]), ...(startTrend != null ? [startTrend] : [])];
  const ticks = ys.length ? niceTicks(Math.min(...ys) - 0.2, Math.max(...ys) + 0.2, 4) : [];
  const lo = ticks[0] ?? 0;
  const hi = ticks.at(-1) ?? 1;
  const y = (kg: number) => TOP + PLOT_HEIGHT - ((kg - lo) / (hi - lo || 1)) * PLOT_HEIGHT;
  const decimals = hi - lo < 4 ? 1 : 0;
  const r = inRange.length > 60 ? 2.25 : 3.5;

  const sel = selected != null ? inRange[selected] : null;
  const last = inRange.at(-1) ?? null;

  const pick = (clientX: number, el: Element) => {
    if (!inRange.length) return;
    const px = clientX - el.getBoundingClientRect().left;
    let best = 0;
    inRange.forEach((p, i) => {
      if (Math.abs(x(p.date) - px) < Math.abs(x(inRange[best].date) - px)) best = i;
    });
    setSelected((cur) => (cur === best ? null : best));
  };

  const onKey = (e: KeyboardEvent) => {
    if (!inRange.length) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const d = e.key === "ArrowLeft" ? -1 : 1;
      setSelected((cur) => Math.min(inRange.length - 1, Math.max(0, (cur ?? inRange.length) + d)));
    } else if (e.key === "Escape") setSelected(null);
  };

  // About five date labels along the bottom.
  const axisDates: string[] = [];
  const stepDays = Math.max(1, Math.ceil(days / Math.max(2, Math.floor(plotW / 56))));
  for (let i = days - 1; i >= 0; i -= stepDays) axisDates.unshift(addDays(from, i));

  return (
    <div data-testid={testId}>
      <div className="mb-2 flex min-h-11 items-center" aria-live="polite">
        {sel ? (
          <p>
            <span className="text-[17px] font-semibold" data-testid={`${testId}-readout`}>
              {sel.kg} kg
            </span>
            <span className="text-[15px] text-label-2"> · trend {sel.trend.toFixed(1)}</span>
            <span className="block text-[13px] text-label-2">{dayFmt.format(fromIsoDate(sel.date))}</span>
          </p>
        ) : (
          <div className="min-w-0 flex-1">{summary}</div>
        )}
      </div>

      <div
        ref={ref}
        role="img"
        aria-label="Weight chart: each weigh-in and the trend. Use the arrow keys to read each weigh-in."
        tabIndex={0}
        onKeyDown={onKey}
        className="touch-pan-y select-none outline-none focus-visible:ring-2 focus-visible:ring-brand"
        style={{ height: TOP + PLOT_HEIGHT + AXIS_BAND }}
      >
        {width > 0 && (
          <svg width={width} height={TOP + PLOT_HEIGHT + AXIS_BAND} onPointerDown={(e) => pick(e.clientX, e.currentTarget)} className="block">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={LEFT} x2={width - RIGHT} y1={y(t)} y2={y(t)} stroke="var(--color-separator)" strokeWidth={1} />
                <text x={LEFT - 6} y={y(t) + 3.5} textAnchor="end" className="tabular fill-label-3 text-[10px]">
                  {formatTick(t, decimals)}
                </text>
              </g>
            ))}
            {axisDates.map((d) => (
              <text key={d} x={x(d)} y={TOP + PLOT_HEIGHT + 16} textAnchor={d === to ? "end" : "middle"} className="tabular fill-label-3 text-[10px]">
                {axisFmt(days).format(fromIsoDate(d))}
              </text>
            ))}
            {sel && <line x1={x(sel.date)} x2={x(sel.date)} y1={TOP} y2={TOP + PLOT_HEIGHT} stroke="var(--color-label)" strokeOpacity={0.35} strokeWidth={1} />}
            {inRange.map((p) => (
              <circle key={p.date} cx={x(p.date)} cy={y(p.kg)} r={p === sel ? 5 : r} fill={p === sel ? INK : DOT} stroke="var(--color-surface)" strokeWidth={2} data-testid="weigh-in-dot" />
            ))}
            {linePoints.length > 1 && (
              <polyline
                points={linePoints.map((p) => `${x(p.date).toFixed(1)},${y(p.trend).toFixed(1)}`).join(" ")}
                fill="none"
                stroke={INK}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                data-testid="trend-line"
              />
            )}
            {last && !sel && (
              <>
                <circle cx={x(last.date)} cy={y(last.trend)} r={4.5} fill={INK} stroke="var(--color-surface)" strokeWidth={2} />
                <text x={x(last.date) - 8} y={y(last.trend) - 9} textAnchor="end" stroke="var(--color-surface)" strokeWidth={3} paintOrder="stroke" className="tabular fill-label text-[11px] font-semibold">
                  {last.trend.toFixed(1)}
                </text>
              </>
            )}
          </svg>
        )}
      </div>

      <div className="mt-1 flex items-center gap-4 text-[12px] text-label-2" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-2 rounded-full" style={{ background: DOT }} /> Weigh-ins
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 rounded-full" style={{ background: INK }} /> Trend (smoothed)
        </span>
      </div>

      <table className="sr-only">
        <caption>Weigh-ins</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Weight, kg</th>
            <th scope="col">Trend, kg</th>
          </tr>
        </thead>
        <tbody>
          {inRange.map((p) => (
            <tr key={p.date}>
              <th scope="row">{dayFmt.format(fromIsoDate(p.date))}</th>
              <td>{p.kg}</td>
              <td>{p.trend.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
