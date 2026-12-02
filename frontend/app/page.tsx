"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  BarChart3,
  BrainCircuit,
  Crosshair,
  DoorOpen,
  Gamepad2,
  Gauge,
  ShieldCheck,
  Target,
  Waves,
} from "lucide-react";
import { api } from "@/lib/api";
import type { ModelComparison } from "@/lib/types";
import { DEFAULT_STATE } from "@/lib/scenario";
import { usePredict } from "@/lib/usePredict";
import { Panel, Stat } from "@/components/ui";
import { WinProbability } from "@/components/WinProbability";
import { ShapChart, ShapLegend } from "@/components/ShapChart";

const LABS = [
  {
    href: "/predictor",
    code: "01",
    title: "Win Predictor",
    icon: Gauge,
    accent: "blue",
    desc: "Build any round state — economy, HP, weapons, bomb — and get CT/T win odds with SHAP drivers and what-if sliders.",
    tags: ["XGBoost", "TreeSHAP", "what-if"],
  },
  {
    href: "/weapons",
    code: "02",
    title: "Weapon Lab",
    icon: Crosshair,
    accent: "purple",
    desc: "Click a hitbox on the body diagram and see damage after armor, range falloff and shots-to-kill for all 33 weapons.",
    tags: ["damage", "armor", "TTK"],
  },
  {
    href: "/accuracy",
    code: "03",
    title: "Accuracy Lab",
    icon: Target,
    accent: "green",
    desc: "Spray a few hundred simulated bullets from any stance and read the heatmap plus hit-location distribution.",
    tags: ["spread", "heatmap", "stance"],
  },
  {
    href: "/wallbang",
    code: "04",
    title: "Wallbang Lab",
    icon: Waves,
    accent: "amber",
    desc: "Stack surfaces by material and thickness, then see damage after each layer and whether the bullet is stopped.",
    tags: ["penetration", "materials", "falloff"],
  },
  {
    href: "/maps",
    code: "05",
    title: "Map & Doors",
    icon: DoorOpen,
    accent: "cyan",
    desc: "An original top-down compound with toggleable doors: watch sightlines open and close in real time.",
    tags: ["sightlines", "doors", "original layout"],
  },
  {
    href: "/history",
    code: "06",
    title: "History & Models",
    icon: BarChart3,
    accent: "red",
    desc: "Every saved prediction and scenario, grade it against the real winner, and compare the three trained models.",
    tags: ["SQLite", "outcomes", "metrics"],
  },
  {
    href: "/simulator",
    code: "07",
    title: "Simulator",
    icon: Gamepad2,
    accent: "cyan",
    desc: "Play a CS:GO-style 3D training compound: tracers, hitboxes, wallbangs, jump spots, distances, first/third-person and spectate, plus full weapon mechanics and slots.",
    tags: ["3D game", "tracers", "loadout"],
  },
];

export default function HomePage() {
  const { result } = usePredict(DEFAULT_STATE, 0);
  const [models, setModels] = useState<ModelComparison | null>(null);

  useEffect(() => {
    api.models().then(setModels).catch(() => setModels(null));
  }, []);

  const xgb = models?.metrics.xgb;

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-2xl border border-ink-600/60 bg-ink-900/60 p-6 sm:p-9">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_280px_at_85%_10%,rgba(56,189,248,0.10),transparent)]" />
        <div className="relative grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="chip border-neon-green/40 text-neon-green">
                <span className="h-1.5 w-1.5 rounded-full bg-neon-green" /> model online
              </span>
              <span className="chip">CS:GO · not CS2</span>
            </div>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl">
              Read the round
              <span className="block text-neon-blue">before it ends.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-400">
              DataScope is a CS:GO analytics and training lab built around a live XGBoost win-probability model.
              Describe the round, explore weapon and utility physics, then send any lab scenario straight into the
              predictor to see how the odds move.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/predictor" className="btn-primary">
                <Gauge className="h-4 w-4" /> Open win predictor
              </Link>
              <Link href="/simulator" className="btn-primary">
                <Gamepad2 className="h-4 w-4" /> Play simulator
              </Link>
              <Link href="/weapons" className="btn-ghost">
                <Crosshair className="h-4 w-4" /> Explore the labs
              </Link>
            </div>
            <div className="mt-7 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Features" value="103" accent="blue" />
              <Stat label="Trees" value="300" accent="purple" />
              <Stat label="Weapons" value="33" accent="green" />
              <Stat label="XGB ROC AUC" value={xgb ? xgb.roc_auc.toFixed(3) : "0.898"} accent="amber" />
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {["XGBoost 2.1.3", "TreeSHAP", "SQLite history", "CS:GO 1.35 data"].map((t) => (
                <span key={t} className="rounded border border-ink-600/70 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">
                  {t}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <Panel title="Live sample" eyebrow="Mirage · post-plant 3v4" bodyClassName="p-4">
              {result ? (
                <WinProbability result={result} compact />
              ) : (
                <div className="py-16 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">Scoring sample round…</div>
              )}
            </Panel>
            <Panel title="Top drivers" eyebrow="SHAP" actions={<ShapLegend />} bodyClassName="px-2 py-3">
              {result ? <ShapChart drivers={result.top_drivers.slice(0, 5)} height={190} /> : <div className="h-[190px]" />}
            </Panel>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <div className="eyebrow">Modules</div>
            <h2 className="text-lg font-semibold text-white">Six labs, one model</h2>
          </div>
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-600">02 — 06 feed the predictor</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {LABS.map((lab) => {
            const Icon = lab.icon;
            const accents: Record<string, string> = {
              blue: "text-neon-blue border-neon-blue/30 bg-neon-blue/[0.06]",
              purple: "text-neon-purple border-neon-purple/30 bg-neon-purple/[0.06]",
              green: "text-neon-green border-neon-green/30 bg-neon-green/[0.06]",
              amber: "text-neon-amber border-neon-amber/30 bg-neon-amber/[0.06]",
              cyan: "text-neon-cyan border-neon-cyan/30 bg-neon-cyan/[0.06]",
              red: "text-neon-red border-neon-red/30 bg-neon-red/[0.06]",
            };
            return (
              <Link
                key={lab.href}
                href={lab.href}
                className="group relative overflow-hidden rounded-xl border border-ink-600/70 bg-ink-800/70 p-4 transition hover:border-neon-blue/40 hover:bg-ink-750/70"
              >
                <div className="flex items-start justify-between">
                  <span className={`grid h-9 w-9 place-items-center rounded-lg border ${accents[lab.accent]}`}>
                    <Icon className="h-5 w-5" strokeWidth={1.6} />
                  </span>
                  <span className="font-mono text-[10px] text-slate-600">{lab.code}</span>
                </div>
                <h3 className="mt-4 flex items-center gap-1 text-sm font-semibold text-slate-100">
                  {lab.title}
                  <ArrowUpRight className="h-3.5 w-3.5 text-slate-600 transition group-hover:text-neon-blue" />
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{lab.desc}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {lab.tags.map((t) => (
                    <span key={t} className="rounded border border-ink-600 px-1.5 py-0.5 font-mono text-[9px] text-slate-500">
                      {t}
                    </span>
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Panel title="How it works" eyebrow="Pipeline" className="lg:col-span-2">
          <ol className="grid gap-4 sm:grid-cols-3">
            {[
              { n: "01", t: "Describe", d: "Map, clock, score, economy, HP, armor, weapons and utility are turned into the model's 103 ordered features." },
              { n: "02", t: "Score", d: "The attached XGBoost pickle returns P(T win) and P(CT win). Nothing is retrained; missing columns default to 0." },
              { n: "03", t: "Explain", d: "TreeSHAP attributes the log-odds to features, ranked into the top eight drivers you see beside the bars." },
            ].map((s) => (
              <li key={s.n} className="rounded-lg border border-ink-700/70 bg-ink-850/50 p-3">
                <div className="font-mono text-[10px] text-neon-blue">{s.n}</div>
                <div className="mt-1 text-sm font-semibold text-slate-200">{s.t}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{s.d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Accuracy" value={xgb ? `${(xgb.accuracy * 100).toFixed(1)}%` : "80.1%"} accent="blue" />
            <Stat label="Precision" value={xgb ? xgb.precision.toFixed(3) : "0.821"} accent="purple" />
            <Stat label="Recall" value={xgb ? xgb.recall.toFixed(3) : "0.781"} accent="green" />
            <Stat label="Latency" value={xgb ? xgb.avg_single_predict_proba_latency_ms.toFixed(1) : "4.3"} unit="ms" accent="amber" />
          </div>
        </Panel>

        <Panel title="Model card" eyebrow="XGBoost 2.1.3">
          <dl className="space-y-2 text-xs">
            {[
              ["Target", "T win (class 1) / CT win (class 0)"],
              ["Features", "103 raw, unscaled columns"],
              ["Estimators", "300 trees · depth 6 · lr 0.1"],
              ["Explainability", "shap.TreeExplainer"],
              ["Training data", "CS:GO round states"],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-ink-700/60 pb-2">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right text-slate-300">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-neon-green" />
            Pickle loaded once at API startup; never retrained.
          </div>
          <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-500">
            <BrainCircuit className="h-3.5 w-3.5 text-neon-purple" />
            Game data sourced from CS:GO weapon scripts and surface properties, with a verification notes file.
          </div>
        </Panel>
      </section>
    </div>
  );
}
