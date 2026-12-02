"use client";

import clsx from "clsx";
import type { PredictResponse } from "@/lib/types";

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export function WinProbability({ result, compact = false }: { result: PredictResponse; compact?: boolean }) {
  const ct = result.ct_win_probability;
  const t = result.t_win_probability;
  const winnerT = result.predicted_winner === "T";

  return (
    <div>
      <div className={clsx("grid grid-cols-2 gap-3", compact && "gap-2")}>
        <div
          className={clsx(
            "relative overflow-hidden rounded-xl border p-3 transition",
            !winnerT ? "border-neon-blue/60 bg-neon-blue/10 shadow-glow" : "border-ink-600/60 bg-ink-850/60",
          )}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-neon-blue">CT</span>
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">Counter-Terrorist</span>
          </div>
          <div className={clsx("mt-2 font-mono tabular-nums", compact ? "text-3xl" : "text-4xl", !winnerT ? "text-white text-glow" : "text-slate-300")}>
            {pct(ct)}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-700">
            <div className="h-full rounded-full bg-gradient-to-r from-neon-blue to-neon-cyan" style={{ width: `${ct * 100}%` }} />
          </div>
        </div>

        <div
          className={clsx(
            "relative overflow-hidden rounded-xl border p-3 transition",
            winnerT ? "border-neon-amber/60 bg-neon-amber/10" : "border-ink-600/60 bg-ink-850/60",
          )}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-neon-amber">T</span>
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">Terrorist</span>
          </div>
          <div className={clsx("mt-2 font-mono tabular-nums", compact ? "text-3xl" : "text-4xl", winnerT ? "text-white" : "text-slate-300")}>
            {pct(t)}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-700">
            <div className="h-full rounded-full bg-gradient-to-r from-neon-amber to-orange-500" style={{ width: `${t * 100}%` }} />
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="chip border-ink-500/70">
            Predicted <span className={winnerT ? "text-neon-amber" : "text-neon-blue"}>{result.predicted_winner}</span>
          </span>
          <span className="chip border-ink-500/70">
            Confidence <span className="text-slate-200">{pct(result.confidence)}</span>
          </span>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate-600">
          {result.latency_ms.toFixed(1)} ms · {result.feature_count} features
        </span>
      </div>

      {result.warnings.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-lg border border-neon-amber/30 bg-neon-amber/5 px-3 py-2 text-[11px] text-neon-amber">
          {result.warnings.map((w) => (
            <li key={w}>· {w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
