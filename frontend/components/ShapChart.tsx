"use client";

import {
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Driver } from "@/lib/types";

function DriverTooltip({ active, payload }: { active?: boolean; payload?: { payload: Driver }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-ink-500 bg-ink-900/95 px-3 py-2 text-[11px] shadow-xl">
      <div className="font-semibold text-slate-100">{d.label}</div>
      <div className="mt-1 font-mono text-[10px] text-slate-400">
        value {d.value} · SHAP {d.shap_value > 0 ? "+" : ""}
        {d.shap_value.toFixed(3)}
      </div>
      <div className="font-mono text-[10px] text-slate-400">
        {d.direction === "T" ? "toward T" : "toward CT"} · {d.delta_pp > 0 ? "+" : ""}
        {d.delta_pp.toFixed(1)} pp from baseline · {d.share_pct}% of |SHAP|
      </div>
    </div>
  );
}

export function ShapChart({ drivers, height = 300 }: { drivers: Driver[]; height?: number }) {
  const data = [...drivers].reverse();
  const maxAbs = Math.max(0.05, ...data.map((d) => Math.abs(d.shap_value)));
  const domain: [number, number] = [-maxAbs * 1.15, maxAbs * 1.15];

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 18, top: 4, bottom: 4 }} barCategoryGap={6}>
          <XAxis
            type="number"
            domain={domain}
            tick={{ fill: "#64748b" }}
            axisLine={{ stroke: "#1d2a48" }}
            tickLine={false}
            tickFormatter={(v: number) => v.toFixed(1)}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={132}
            tick={{ fill: "#94a3b8" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<DriverTooltip />} cursor={{ fill: "rgba(56,189,248,0.05)" }} />
          <ReferenceLine x={0} stroke="#334155" />
          <Bar dataKey="shap_value" radius={[2, 2, 2, 2]} isAnimationActive={false}>
            {data.map((d) => (
              <Cell key={d.feature} fill={d.direction === "T" ? "#fbbf24" : "#38bdf8"} fillOpacity={0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ShapLegend() {
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-sm bg-neon-amber" /> pushes T
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-sm bg-neon-blue" /> pushes CT
      </span>
    </div>
  );
}
