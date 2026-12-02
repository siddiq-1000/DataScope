"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Check, Clock, Download, RefreshCw, X } from "lucide-react";
import { api } from "@/lib/api";
import type { HistoryEntry, HistoryStats, ModelComparison } from "@/lib/types";
import { Panel, Segmented, Stat, ErrorBox, Loading, Note } from "@/components/ui";
import { mapName } from "@/lib/scenario";

const METRIC_KEYS = [
  ["accuracy", "Accuracy"],
  ["precision", "Precision"],
  ["recall", "Recall"],
  ["f1_score", "F1"],
  ["roc_auc", "ROC AUC"],
] as const;

export default function HistoryPage() {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [stats, setStats] = useState<HistoryStats | null>(null);
  const [models, setModels] = useState<ModelComparison | null>(null);
  const [filter, setFilter] = useState<"all" | "prediction" | "scenario">("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([api.history(100), api.models()])
      .then(([h, m]) => {
        setEntries(h.entries);
        setStats(h.stats);
        setModels(m);
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const grade = async (id: string, winner: "CT" | "T") => {
    try {
      const updated = await api.setOutcome(id, winner);
      setEntries((prev) => prev.map((e) => (e.id === id ? updated : e)));
      const refreshed = await api.history(100);
      setStats(refreshed.stats);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const filtered = useMemo(
    () => (filter === "all" ? entries : entries.filter((e) => e.kind === filter)),
    [entries, filter],
  );

  const selectedEntry = entries.find((e) => e.id === selected) ?? null;

  const exportJson = () => {
    // Raw request/response rows — exactly what a retraining pipeline needs.
    const payload = { exported_at: new Date().toISOString(), count: entries.length, entries };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `datascope-history-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const chartData = models
    ? METRIC_KEYS.map(([key, label]) => ({
        metric: label,
        "Logistic Regression": Number((models.metrics.logreg[key] * 100).toFixed(2)),
        "Random Forest": Number((models.metrics.rf[key] * 100).toFixed(2)),
        XGBoost: Number((models.metrics.xgb[key] * 100).toFixed(2)),
      }))
    : [];

  if (error && entries.length === 0) return <ErrorBox message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="eyebrow">Lab 06 · Persistence</div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">History &amp; Models</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Saved predictions and lab scenarios, graded against the real round winner, plus the model comparison from
            your training metrics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost" onClick={exportJson} disabled={entries.length === 0}>
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
          <button className="btn-ghost" onClick={load}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Saved entries" value={stats?.total ?? 0} accent="blue" />
        <Stat label="Predictions" value={stats?.predictions ?? 0} accent="purple" />
        <Stat label="Graded rounds" value={stats?.graded ?? 0} accent="green" />
        <Stat
          label="Recorded accuracy"
          value={stats?.graded_accuracy != null ? `${(stats.graded_accuracy * 100).toFixed(0)}%` : "—"}
          accent="amber"
          hint="Accuracy on entries where you attached the real winner"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          <Panel
            title="Saved history"
            eyebrow="SQLite · POST /history"
            actions={
              <Segmented
                options={[
                  { value: "all", label: "All" },
                  { value: "prediction", label: "Predictions" },
                  { value: "scenario", label: "Scenarios" },
                ]}
                value={filter}
                onChange={setFilter}
                className="w-[260px]"
              />
            }
            bodyClassName="p-0"
          >
            {loading ? (
              <div className="p-4"><Loading label="Loading history…" /></div>
            ) : filtered.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <p className="text-[11px] text-slate-500">No entries yet. Save a prediction or a lab scenario to see it here.</p>
                <a href="/predictor" className="btn-primary mt-3">
                  Run a sample prediction
                </a>
              </div>
            ) : (
              <div className="max-h-[520px] overflow-auto">
                <table className="table-hud">
                  <thead className="sticky top-0 bg-ink-800">
                    <tr>
                      <th>When</th>
                      <th>Label</th>
                      <th className="text-right">T win</th>
                      <th>Pred.</th>
                      <th>Actual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((e) => (
                      <tr key={e.id} onClick={() => setSelected(e.id)} className={`cursor-pointer ${selected === e.id ? "bg-neon-blue/5" : ""}`}>
                        <td className="whitespace-nowrap font-mono text-[10px] text-slate-500">
                          {new Date(e.created_at).toLocaleString(undefined, { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
                        </td>
                        <td className="max-w-[220px]">
                          <div className="truncate text-[11px] text-slate-200">{e.label ?? "Untitled"}</div>
                          <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-slate-600">
                            <span className={e.kind === "prediction" ? "text-neon-blue/80" : "text-neon-purple/80"}>{e.kind}</span>
                            <span>· {e.source ?? "—"} {e.request?.map ? `· ${mapName(e.request.map)}` : ""}</span>
                          </div>
                        </td>
                        <td className="num text-right text-slate-200">{e.t_prob != null ? `${(e.t_prob * 100).toFixed(1)}%` : "—"}</td>
                        <td>
                          {e.predicted_winner ? (
                            <span className={`font-mono text-[10px] ${e.predicted_winner === "T" ? "text-neon-amber" : "text-neon-blue"}`}>{e.predicted_winner}</span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                        <td onClick={(ev) => ev.stopPropagation()}>
                          {e.actual_winner ? (
                            <span className="flex items-center gap-1 font-mono text-[10px]">
                              <span className={e.actual_winner === "T" ? "text-neon-amber" : "text-neon-blue"}>{e.actual_winner}</span>
                              {e.correct ? <Check className="h-3 w-3 text-neon-green" /> : <X className="h-3 w-3 text-neon-red" />}
                            </span>
                          ) : e.kind === "prediction" ? (
                            <span className="flex gap-1">
                              <button className="rounded border border-neon-blue/40 px-1 py-0.5 font-mono text-[9px] text-neon-blue hover:bg-neon-blue/10" onClick={() => grade(e.id, "CT")}>CT</button>
                              <button className="rounded border border-neon-amber/40 px-1 py-0.5 font-mono text-[9px] text-neon-amber hover:bg-neon-amber/10" onClick={() => grade(e.id, "T")}>T</button>
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Round-trip" eyebrow="Predict → grade → export">
            <ol className="space-y-2.5 text-[11px] leading-relaxed text-slate-400">
              <li className="flex gap-2">
                <span className="font-mono text-neon-blue">01</span>
                <span>
                  <span className="text-slate-200">Save</span> a prediction in the Win Predictor or any lab. The exact
                  request and the model response (probabilities + top drivers) are stored together.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono text-neon-blue">02</span>
                <span>
                  <span className="text-slate-200">Grade</span> it by clicking CT or T in the Actual column — the row now
                  carries the true label and whether the model was right.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono text-neon-blue">03</span>
                <span>
                  <span className="text-slate-200">Export JSON</span> and feed the graded rows to a future training run.
                  The current pickle is never touched by this app.
                </span>
              </li>
            </ol>
          </Panel>

          {selectedEntry && (
            <Panel title="Entry detail" eyebrow={`id ${selectedEntry.id}`} actions={
              <button className="btn-ghost px-2 py-1" onClick={() => setSelected(null)}>
                <X className="h-3 w-3" /> Close
              </button>
            }>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-ink-600/60 bg-ink-850/60 p-2.5">
                  <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">CT win</div>
                  <div className="font-mono text-lg text-neon-blue">{selectedEntry.ct_prob != null ? `${(selectedEntry.ct_prob * 100).toFixed(1)}%` : "—"}</div>
                </div>
                <div className="rounded-lg border border-ink-600/60 bg-ink-850/60 p-2.5">
                  <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">T win</div>
                  <div className="font-mono text-lg text-neon-amber">{selectedEntry.t_prob != null ? `${(selectedEntry.t_prob * 100).toFixed(1)}%` : "—"}</div>
                </div>
                <div className="rounded-lg border border-ink-600/60 bg-ink-850/60 p-2.5">
                  <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">Round</div>
                  <div className="font-mono text-sm text-slate-200">
                    {selectedEntry.request ? `${selectedEntry.request.ct_score}-${selectedEntry.request.t_score} · ${selectedEntry.request.time_left}s` : "—"}
                  </div>
                </div>
              </div>

              {selectedEntry.response?.top_drivers?.length ? (
                <div className="mt-4">
                  <div className="mb-2 font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500">Top drivers at save time</div>
                  <div className="space-y-1.5">
                    {selectedEntry.response.top_drivers.slice(0, 5).map((d) => (
                      <div key={d.feature} className="flex items-center gap-2">
                        <span className="w-36 truncate text-[10px] text-slate-400">{d.label}</span>
                        <div className="relative h-2 flex-1 rounded bg-ink-700">
                          <div
                            className={`absolute top-0 h-2 rounded ${d.direction === "T" ? "bg-neon-amber" : "bg-neon-blue"}`}
                            style={{
                              width: `${Math.min(50, Math.abs(d.shap_value) * 18)}%`,
                              left: d.direction === "T" ? "50%" : undefined,
                              right: d.direction === "CT" ? "50%" : undefined,
                            }}
                          />
                          <div className="absolute left-1/2 top-[-2px] h-3 w-px bg-slate-600" />
                        </div>
                        <span className="w-14 text-right font-mono text-[10px] text-slate-400">
                          {d.shap_value > 0 ? "+" : ""}
                          {d.shap_value.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-3 text-[11px] text-slate-500">Scenario saved without a prediction snapshot.</div>
              )}

              <div className="mt-4 flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-600">
                <Clock className="h-3 w-3" /> {new Date(selectedEntry.created_at).toLocaleString()}
                {selectedEntry.outcome_at && <span>· graded {new Date(selectedEntry.outcome_at).toLocaleString()}</span>}
              </div>
            </Panel>
          )}
        </div>

        <div className="space-y-4 xl:col-span-5">
          <Panel title="Model comparison" eyebrow="metrics.json">
            {models ? (
              <>
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 4, right: 8, bottom: 0, left: -18 }} barGap={3}>
                      <CartesianGrid stroke="rgba(29,42,72,0.6)" vertical={false} />
                      <XAxis dataKey="metric" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={{ stroke: "#1d2a48" }} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} unit="%" />
                      <Tooltip
                        contentStyle={{ background: "#0a1020", border: "1px solid #1d2a48", borderRadius: 8, fontSize: 11 }}
                        formatter={(v: number) => [`${v}%`, ""]}
                      />
                      <Legend wrapperStyle={{ fontSize: 10, fontFamily: "var(--font-mono)" }} />
                      <Bar dataKey="Logistic Regression" fill="#a78bfa" fillOpacity={0.55} radius={[2, 2, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="Random Forest" fill="#34d399" fillOpacity={0.55} radius={[2, 2, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="XGBoost" fill="#38bdf8" fillOpacity={0.95} radius={[2, 2, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <table className="table-hud mt-3">
                  <thead>
                    <tr>
                      <th>Model</th>
                      <th className="text-right">Acc</th>
                      <th className="text-right">F1</th>
                      <th className="text-right">AUC</th>
                      <th className="text-right">ms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(["logreg", "rf", "xgb"] as const).map((k) => (
                      <tr key={k} className={k === "xgb" ? "bg-neon-blue/5" : ""}>
                        <td className={k === "xgb" ? "text-neon-blue" : "text-slate-300"}>{models.labels[k]}</td>
                        <td className="num text-right">{(models.metrics[k].accuracy * 100).toFixed(1)}%</td>
                        <td className="num text-right">{models.metrics[k].f1_score.toFixed(3)}</td>
                        <td className="num text-right">{models.metrics[k].roc_auc.toFixed(3)}</td>
                        <td className="num text-right text-slate-500">{models.metrics[k].avg_single_predict_proba_latency_ms.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-3">
                  <Note>{models.note}</Note>
                </div>
              </>
            ) : (
              <Loading label="Loading metrics…" />
            )}
          </Panel>

          <Panel title="Outcome grading" eyebrow="POST /outcome">
            <p className="text-[11px] leading-relaxed text-slate-500">
              Click <span className="font-mono text-neon-blue">CT</span> or <span className="font-mono text-neon-amber">T</span> in
              the Actual column to attach the real winner. The API stores the outcome next to the saved features and
              prediction, so the row can be used later for retraining — without touching the current pickle.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Stat label="Correct" value={stats?.graded_correct ?? 0} accent="green" />
              <Stat label="Avg confidence" value={stats?.avg_confidence != null ? `${(stats.avg_confidence * 100).toFixed(0)}%` : "—"} accent="purple" />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
