"use client";

import { useEffect, useMemo, useState } from "react";
import { BookmarkPlus, Check, RotateCcw, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import type { PredictResponse, RoundState, Side, SideState, Weapon } from "@/lib/types";
import { DEFAULT_STATE, MAPS, clampSide, cloneState, takeStashedScenario } from "@/lib/scenario";
import { usePredict } from "@/lib/usePredict";
import { Panel, Slider, Toggle, Segmented, ErrorBox, Note } from "@/components/ui";
import { SideEditor } from "@/components/SideEditor";
import { WinProbability } from "@/components/WinProbability";
import { ShapChart, ShapLegend } from "@/components/ShapChart";

const PRESETS: { id: string; label: string; hint: string; state: RoundState }[] = [
  { id: "postplant", label: "Post-plant 3v4", hint: "Mirage, 38s, 4 Ts alive", state: DEFAULT_STATE },
  {
    id: "pistol",
    label: "Pistol round",
    hint: "0-0, full HP, pistols",
    state: {
      map: "de_dust2",
      time_left: 95,
      ct_score: 0,
      t_score: 0,
      bomb_planted: false,
      ct: { players_alive: 5, health: 500, armor: 0, helmets: 0, defuse_kits: 0, money: 800, weapons: { usps: 3, p250: 1 }, grenades: { flashbang: 2 } },
      t: { players_alive: 5, health: 500, armor: 0, helmets: 0, defuse_kits: 0, money: 800, weapons: { glock: 4, tec9: 1 }, grenades: { flashbang: 2, smokegrenade: 1 } },
    },
  },
  {
    id: "retake",
    label: "1v1 retake",
    hint: "Bomb down, 22s left",
    state: {
      map: "de_inferno",
      time_left: 22,
      ct_score: 7,
      t_score: 6,
      bomb_planted: true,
      ct: { players_alive: 1, health: 64, armor: 48, helmets: 0, defuse_kits: 1, money: 900, weapons: { m4a1s: 1 }, grenades: { flashbang: 1 } },
      t: { players_alive: 1, health: 37, armor: 0, helmets: 0, defuse_kits: 0, money: 500, weapons: { ak47: 1 }, grenades: {} },
    },
  },
  {
    id: "eco",
    label: "CT eco hold",
    hint: "2v5, no armor",
    state: {
      map: "de_nuke",
      time_left: 70,
      ct_score: 3,
      t_score: 8,
      bomb_planted: false,
      ct: { players_alive: 2, health: 200, armor: 0, helmets: 0, defuse_kits: 0, money: 1100, weapons: { p250: 2 }, grenades: { smokegrenade: 1 } },
      t: { players_alive: 5, health: 430, armor: 400, helmets: 3, defuse_kits: 0, money: 5200, weapons: { ak47: 3, awp: 1 }, grenades: { hegrenade: 2, flashbang: 3 } },
    },
  },
];

export default function PredictorPage() {
  const [state, setState] = useState<RoundState>(DEFAULT_STATE);
  const [weapons, setWeapons] = useState<Weapon[]>([]);
  const [baseline, setBaseline] = useState<RoundState | null>(null);
  const [baselineResult, setBaselineResult] = useState<PredictResponse | null>(null);
  const [fromLab, setFromLab] = useState(false);
  const [label, setLabel] = useState("");
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const { result, error, loading } = usePredict(state);

  useEffect(() => {
    api.weapons().then((d) => setWeapons(d.weapons ?? [])).catch(() => setWeapons([]));
    const pending = takeStashedScenario();
    if (pending) {
      setState(pending.state);
      setBaseline(pending.baseline);
      setFromLab(true);
      if (pending.baseline) {
        api.predict(pending.baseline).then(setBaselineResult).catch(() => setBaselineResult(null));
      }
    }
  }, []);

  const updateSide = (side: Side, patch: Partial<SideState>) => {
    setState((prev) => {
      const next = cloneState(prev);
      const key = side === "CT" ? "ct" : "t";
      next[key] = clampSide({ ...next[key], ...patch });
      return next;
    });
    setSaved(false);
  };

  const delta = useMemo(() => {
    if (!result || !baselineResult) return null;
    return (result.t_win_probability - baselineResult.t_win_probability) * 100;
  }, [result, baselineResult]);

  const save = async () => {
    if (!result) return;
    try {
      await api.saveHistory({
        kind: "prediction",
        label: label || `${MAPS.find((m) => m.id === state.map)?.name ?? "Unknown"} · ${state.ct_score}-${state.t_score} · ${state.time_left}s`,
        source: fromLab ? "from-lab" : "predictor",
        request: state,
        response: result,
      });
      setSaved(true);
      setSaveError(null);
      setLabel("");
    } catch (e) {
      setSaveError((e as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="eyebrow">Lab 01 · XGBoost + TreeSHAP</div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Win Predictor</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Describe the round and get the model&apos;s CT/T win probability with the eight strongest SHAP drivers.
            Every change re-scores the live model.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {loading && <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-neon-blue/70">scoring…</span>}
          <button className="btn-ghost" onClick={() => { setState(DEFAULT_STATE); setBaseline(null); setBaselineResult(null); setFromLab(false); setSaved(false); }}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </header>

      {fromLab && result && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-neon-purple/40 bg-neon-purple/[0.07] px-4 py-3">
          <Sparkles className="h-4 w-4 text-neon-purple" />
          <span className="text-sm text-slate-200">Scenario received from a lab.</span>
          <span className="font-mono text-[11px] text-slate-400">
            T win {baselineResult ? `${(baselineResult.t_win_probability * 100).toFixed(1)}% → ` : ""}
            <span className="text-white">{(result.t_win_probability * 100).toFixed(1)}%</span>
            {delta !== null && (
              <span className={delta >= 0 ? "ml-2 text-neon-amber" : "ml-2 text-neon-blue"}>
                ({delta >= 0 ? "+" : ""}
                {delta.toFixed(1)} pp)
              </span>
            )}
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => { setState(cloneState(p.state)); setFromLab(false); setBaseline(null); setBaselineResult(null); setSaved(false); }}
            className="rounded-lg border border-ink-600/70 bg-ink-800/60 px-3 py-2 text-left transition hover:border-neon-blue/40"
          >
            <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-slate-200">{p.label}</span>
            <span className="block text-[10px] text-slate-500">{p.hint}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <Panel title="Round context" eyebrow="Inputs 01–04">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <label className="col-span-2 block">
                <span className="field-label">Map</span>
                <select className="select" value={state.map ?? ""} onChange={(e) => setState({ ...state, map: e.target.value })}>
                  {MAPS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="field-label">CT score</span>
                <input type="number" className="input" min={0} max={30} value={state.ct_score} onChange={(e) => setState({ ...state, ct_score: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })} />
              </label>
              <label className="block">
                <span className="field-label">T score</span>
                <input type="number" className="input" min={0} max={30} value={state.t_score} onChange={(e) => setState({ ...state, t_score: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })} />
              </label>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Slider
                label="Time left"
                value={state.time_left}
                min={0}
                max={115}
                onChange={(v) => setState({ ...state, time_left: v })}
                format={(v) => `${v}s`}
                hint="Round clock, seconds"
              />
              <Toggle
                checked={state.bomb_planted}
                onChange={(v) => setState({ ...state, bomb_planted: v })}
                label="Bomb planted"
                hint={state.bomb_planted ? "T already has the plant" : "No plant yet"}
              />
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <SideEditor side="CT" state={state.ct} onChange={(p) => updateSide("CT", p)} weapons={weapons} />
            <SideEditor side="T" state={state.t} onChange={(p) => updateSide("T", p)} weapons={weapons} />
          </div>

          <Note>
            Team HP and armor are totals across living players (5 alive = 500 HP max), matching the model&apos;s
            <span className="font-mono"> ct_health</span> / <span className="font-mono">t_armor</span> training columns.
            Weapons and grenades are counts per team.
          </Note>
        </div>

        <div className="space-y-5 lg:col-span-5">
          <div className="sticky top-24 space-y-5">
            <Panel
              title="Win probability"
              eyebrow="Model output"
              actions={<span className="chip border-neon-green/40 text-neon-green">live</span>}
            >
              {error ? (
                <ErrorBox message={error} />
              ) : result ? (
                <WinProbability result={result} />
              ) : (
                <div className="py-10 text-center font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500">Waiting for API…</div>
              )}
            </Panel>

            <Panel title="Why this prediction" eyebrow="Top 8 SHAP drivers" actions={<ShapLegend />}>
              {result ? <ShapChart drivers={result.top_drivers} /> : <div className="h-[300px]" />}
              <Note>
                SHAP values are log-odds contributions relative to the model baseline. Amber pushes toward a T win,
                blue toward CT. &ldquo;pp from baseline&rdquo; shows the single-feature probability change.
              </Note>
            </Panel>

            <Panel title="What-if sliders" eyebrow="Live re-score">
              <div className="space-y-3">
                <Slider label="T players alive" value={state.t.players_alive} min={0} max={5} onChange={(v) => updateSide("T", { players_alive: v, health: Math.min(state.t.health ?? 0, v * 100) })} format={(v) => `${v}`} />
                <Slider label="CT team HP" value={state.ct.health ?? 0} min={0} max={Math.max(100, state.ct.players_alive * 100)} step={5} onChange={(v) => updateSide("CT", { health: v })} format={(v) => `${v}`} />
                <Slider label="Time left" value={state.time_left} min={0} max={115} onChange={(v) => setState({ ...state, time_left: v })} format={(v) => `${v}s`} />
                <Segmented
                  options={[
                    { value: "planted", label: "Bomb down" },
                    { value: "open", label: "Bomb up" },
                  ]}
                  value={state.bomb_planted ? "planted" : "open"}
                  onChange={(v) => setState({ ...state, bomb_planted: v === "planted" })}
                />
              </div>
            </Panel>

            <Panel title="Save prediction" eyebrow="History">
              <div className="flex gap-2">
                <input className="input flex-1" placeholder="Label (optional)" value={label} maxLength={110} onChange={(e) => { setLabel(e.target.value); setSaved(false); }} />
                <button className="btn-primary" onClick={save} disabled={!result || saved}>
                  {saved ? <Check className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                  {saved ? "Saved" : "Save"}
                </button>
              </div>
              {saveError && <div className="mt-2 text-[11px] text-neon-red">{saveError}</div>}
              <div className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-600">
                Stored in the history database · attach the real winner later
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}
