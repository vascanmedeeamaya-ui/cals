"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { barLabel, formatTick, labelEvery, niceTicks, periodName, type BarDatum, type Bucket } from "@/lib/chart";
import { useWidth } from "./useWidth";

const PLOT_HEIGHT = 168;
const AXIS_BAND = 22; // room for the day/week/month labels under the bars
const TOP = 18; // room for the target label
const GAP = 2; // surface gap between neighbouring bars
const MAX_BAR = 24;
const LEFT = 40; // room for the value labels ("15,000" → "15K"), so bars never cover them

interface BarChartProps {
  bars: BarDatum[];
  bucket: Bucket;
  dayCount: number;
  /** Bar color (a CSS color or var). */
  color: string;
  /** "Target" for calories, "Goal" for steps. */
  targetName: string;
  /** What one value is, e.g. "kcal" or "steps". */
  unit: string;
  /** Shown in the readout row when no bar is selected. */
  summary: ReactNode;
  /** Extra action for a selected day (e.g. "Edit"). */
  selectedAction?: (bar: BarDatum) => ReactNode;
  /** For VoiceOver, and the hidden table. */
  title: string;
  testId: string;
  /** "average": a week/month bar is the daily average (default). "sum": it's the total. */
  aggregate?: "average" | "sum";
  /** How a value reads in the readout (default: "8,421 steps"). */
  formatValue?: (v: number) => string;
}

/**
 * Bars per day (or week / month average) with the target drawn as a line.
 * Tap a bar (or use the arrow keys) to read it; tap it again to go back to the summary.
 */
export function BarChart({ bars, bucket, dayCount, color, targetName, unit, summary, selectedAction, title, testId, aggregate = "average", formatValue }: BarChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [selected, setSelected] = useState<number | null>(null);
  const sel = selected != null && selected < bars.length ? bars[selected] : null;

  const values = bars.flatMap((b) => [b.value ?? 0, b.target ?? 0]);
  const ticks = niceTicks(0, Math.max(1, ...values) * 1.04, 3);
  const top = ticks.at(-1) ?? 1;
  const plotW = Math.max(1, width - LEFT);
  const band = bars.length ? plotW / bars.length : 0;
  const barW = Math.max(1, Math.min(MAX_BAR, band - GAP));
  const y = (v: number) => TOP + PLOT_HEIGHT - (v / top) * PLOT_HEIGHT;
  const showLabel = labelEvery(bars.length, Math.max(2, Math.floor(plotW / 44)));
  const isAverage = aggregate === "average" && bucket !== "day";
  const show = (v: number) => (formatValue ? formatValue(v) : `${Math.round(v).toLocaleString("en")} ${unit}`);

  // The target as a step line across the bars it applies to.
  let targetPath = "";
  bars.forEach((b, i) => {
    if (b.target == null) return;
    const x0 = LEFT + i * band;
    const prev = bars[i - 1]?.target;
    targetPath += `${prev == null ? "M" : "L"}${x0.toFixed(1)},${y(b.target).toFixed(1)}H${(x0 + band).toFixed(1)}`;
  });
  const lastTarget = [...bars].reverse().find((b) => b.target != null)?.target ?? null;

  const pick = (clientX: number, el: Element) => {
    const rect = el.getBoundingClientRect();
    const i = Math.min(bars.length - 1, Math.max(0, Math.floor(((clientX - rect.left - LEFT) / (rect.width - LEFT)) * bars.length)));
    setSelected((cur) => (cur === i ? null : i));
  };

  const onKey = (e: KeyboardEvent) => {
    if (!bars.length) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const d = e.key === "ArrowLeft" ? -1 : 1;
      setSelected((cur) => Math.min(bars.length - 1, Math.max(0, (cur ?? bars.length) + d)));
    } else if (e.key === "Escape") setSelected(null);
  };

  return (
    <div data-testid={testId}>
      <div className="mb-2 flex min-h-11 items-center gap-2" aria-live="polite">
        {sel ? (
          <>
            <p className="min-w-0 flex-1">
              <span className="text-[17px] font-semibold" data-testid={`${testId}-readout`}>
                {sel.value == null ? "Nothing logged" : show(sel.value)}
              </span>
              <span className="block text-[13px] text-label-2">
                {periodName(sel, bucket)}
                {isAverage && sel.value != null && ` · average of ${sel.days} ${sel.days === 1 ? "day" : "days"}`}
                {sel.target != null && ` · ${targetName.toLowerCase()} ${Math.round(sel.target).toLocaleString("en")}`}
              </span>
            </p>
            {selectedAction?.(sel)}
          </>
        ) : (
          <div className="min-w-0 flex-1">{summary}</div>
        )}
      </div>

      <div
        ref={ref}
        role="img"
        aria-label={`${title}. Use the arrow keys to read each ${bucket}.`}
        tabIndex={0}
        onKeyDown={onKey}
        className="relative touch-pan-y select-none outline-none focus-visible:ring-2 focus-visible:ring-brand"
        style={{ height: TOP + PLOT_HEIGHT + AXIS_BAND }}
      >
        {width > 0 && (
          <svg width={width} height={TOP + PLOT_HEIGHT + AXIS_BAND} onPointerDown={(e) => pick(e.clientX, e.currentTarget)} className="block">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={LEFT} x2={width} y1={y(t)} y2={y(t)} stroke="var(--color-separator)" strokeWidth={1} />
                <text x={LEFT - 6} y={y(t) + 3.5} textAnchor="end" className="tabular fill-label-3 text-[10px]">
                  {formatTick(t)}
                </text>
              </g>
            ))}
            {bars.map((b, i) => {
              if (b.value == null || b.value <= 0) return null;
              const h = Math.max(2, (b.value / top) * PLOT_HEIGHT);
              const x = LEFT + i * band + (band - barW) / 2;
              const r = Math.min(4, barW / 2, h);
              const yTop = TOP + PLOT_HEIGHT - h;
              const d = `M${x},${TOP + PLOT_HEIGHT}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + barW - r}Q${x + barW},${yTop} ${x + barW},${yTop + r}V${TOP + PLOT_HEIGHT}Z`;
              const dim = sel && sel !== b;
              return <path key={b.key} d={d} style={{ fill: color }} opacity={b.partial ? 0.45 : dim ? 0.55 : 1} data-testid="bar" />;
            })}
            {targetPath && <path d={targetPath} fill="none" stroke="var(--color-label)" strokeOpacity={0.7} strokeWidth={1.5} strokeLinejoin="round" />}
            {lastTarget != null && (
              <text x={width - 2} y={y(lastTarget) - 5} textAnchor="end" stroke="var(--color-surface)" strokeWidth={3} paintOrder="stroke" className="tabular fill-label-2 text-[11px]">
                {targetName} {formatTick(Math.round(lastTarget))}
              </text>
            )}
            {sel && <rect x={LEFT + selected! * band} y={TOP} width={band} height={PLOT_HEIGHT} fill="var(--color-label)" opacity={0.05} />}
            {bars.map((b, i) =>
              showLabel(i) ? (
                <text
                  key={b.key}
                  x={i === bars.length - 1 && bucket !== "day" ? width : LEFT + i * band + band / 2}
                  y={TOP + PLOT_HEIGHT + 15}
                  textAnchor={i === bars.length - 1 && bucket !== "day" ? "end" : "middle"}
                  className="tabular fill-label-3 text-[10px]"
                >
                  {barLabel(b, bucket, dayCount)}
                </text>
              ) : null,
            )}
          </svg>
        )}
      </div>

      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{bucket === "day" ? "Day" : bucket === "week" ? "Week" : "Month"}</th>
            <th scope="col">{unit}</th>
            <th scope="col">{targetName}</th>
          </tr>
        </thead>
        <tbody>
          {bars.map((b) => (
            <tr key={b.key}>
              <th scope="row">{periodName(b, bucket)}</th>
              <td>{b.value == null ? "—" : Math.round(b.value).toLocaleString("en")}</td>
              <td>{b.target == null ? "—" : Math.round(b.target).toLocaleString("en")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
