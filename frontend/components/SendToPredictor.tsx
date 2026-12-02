"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BookmarkPlus, Check, Radio, Zap } from "lucide-react";
import { api } from "@/lib/api";
import type { PredictResponse, RoundState } from "@/lib/types";
import { stashScenario } from "@/lib/scenario";
import { Note } from "./ui";

/**
 * Labs produce a round state; this panel sends it through /predict, compares it with a
 * baseline round state, lets the user save it to history and opens it in the predictor.
 */
export function SendToPredictor({
  state,
  baseline,
  source,
  summary,
}: {
  state: RoundState;
  baseline?: RoundState;
  source: string;
  summary: string;
}) {
  const router = useRouter();
  const [scenario, setScenario] = useState<PredictResponse | null>(null);
  const [base, setBase] = useState<PredictResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let alive = true;
    setSaved(false);
    const jobs = [api.predict(state).then((r) => alive && setScenario(r))];
    if (baseline) jobs.push(api.predict(baseline).then((r) => alive && setBase(r)));
    Promise.all(jobs).catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(state), JSON.stringify(baseline)]);

  const delta =
    scenario && base ? (scenario.t_win_probability - base.t_win_probability) * 100 : null;

  const save = async () => {
    if (!scenario) return;
    try {
      await api.saveHistory({
        kind: "scenario",
        label: summary.slice(0, 110),
        source,
        request: state,
        response: scenario,
      });
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const open = () => {
    stashScenario(state, baseline);
    router.push("/predictor");
  };

  return (
    <div className="rounded-xl border border-neon-purple/30 bg-neon-purple/[0.04] p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-neon-purple" />
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-neon-purple">Model link</span>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">{source}</span>
      </div>

      <p className="mt-2 text-xs text-slate-400">{summary}</p>

      {error && <div className="mt-2 text-[11px] text-neon-red">{error}</div>}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-ink-600/60 bg-ink-900/60 px-3 py-2">
          <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">Baseline T win</div>
          <div className="font-mono text-xl text-slate-200">
            {base ? `${(base.t_win_probability * 100).toFixed(1)}%` : "—"}
          </div>
        </div>
        <div className="rounded-lg border border-neon-purple/40 bg-neon-purple/10 px-3 py-2">
          <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-neon-purple/80">Scenario T win</div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-xl text-white">
              {scenario ? `${(scenario.t_win_probability * 100).toFixed(1)}%` : "…"}
            </span>
            {delta !== null && (
              <span className={`font-mono text-[11px] ${delta >= 0 ? "text-neon-amber" : "text-neon-blue"}`}>
                {delta >= 0 ? "+" : ""}
                {delta.toFixed(1)} pp
              </span>
            )}
          </div>
        </div>
      </div>

      {scenario && scenario.top_drivers[0] && (
        <div className="mt-2 flex items-center gap-2 font-mono text-[10px] text-slate-500">
          <Zap className="h-3 w-3 text-neon-amber" />
          Top driver: <span className="text-slate-300">{scenario.top_drivers[0].label}</span>
          <span className={scenario.top_drivers[0].direction === "T" ? "text-neon-amber" : "text-neon-blue"}>
            ({scenario.top_drivers[0].direction})
          </span>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn-purple" onClick={open} disabled={!scenario}>
          Open in predictor <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <button type="button" className="btn-ghost" onClick={save} disabled={!scenario || saved}>
          {saved ? <Check className="h-3.5 w-3.5 text-neon-green" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
          {saved ? "Saved" : "Save scenario"}
        </button>
      </div>

      <div className="mt-3">
        <Note>
          Sends this exact round state to the live <span className="font-mono">POST /predict</span> endpoint. The delta is
          the change in T win probability versus the baseline state above.
        </Note>
      </div>
    </div>
  );
}
