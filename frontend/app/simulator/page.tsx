"use client";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { Gamepad2, Layers, Sigma } from "lucide-react";
import { api } from "@/lib/api";
import type { LoadoutFile, Material } from "@/lib/types";
import { ErrorBox, Loading } from "@/components/ui";
import { SimulatorGame } from "@/components/sim/SimulatorGame";
import { MechanicsPanel } from "@/components/sim/MechanicsPanel";
import { SlotsPanel } from "@/components/sim/SlotsPanel";

type Tab = "game" | "mechanics" | "slots";

const TABS: { id: Tab; label: string; icon: typeof Gamepad2 }[] = [
  { id: "game", label: "Game mode", icon: Gamepad2 },
  { id: "mechanics", label: "Weapon mechanics", icon: Sigma },
  { id: "slots", label: "Loadout & slots", icon: Layers },
];

export default function SimulatorPage() {
  const [tab, setTab] = useState<Tab>("game");
  const [loadout, setLoadout] = useState<LoadoutFile | null>(null);
  const [materials, setMaterials] = useState<Material[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash.replace("#", "") as Tab;
    if (TABS.some((t) => t.id === hash)) setTab(hash);
    Promise.all([api.loadout(), api.materials()])
      .then(([l, m]) => {
        setLoadout(l);
        setMaterials(m.materials ?? []);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const choose = (t: Tab) => {
    setTab(t);
    history.replaceState(null, "", t === "game" ? window.location.pathname : `#${t}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <div className="eyebrow">07 · Simulator</div>
          <h1 className="hud-title text-2xl">CS:GO training simulator</h1>
        </div>
        <div className="flex flex-wrap gap-2" role="tablist">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={active}
                onClick={() => choose(t.id)}
                className={clsx(
                  "flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition",
                  active
                    ? "border-neon-cyan bg-neon-cyan text-ink-950 shadow-[0_0_18px_rgba(34,211,238,0.35)]"
                    : "border-ink-500 bg-ink-800 text-slate-200 hover:border-neon-cyan hover:text-white",
                )}
              >
                <Icon className="h-4 w-4" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>
      {error && <ErrorBox message={error} />}
      {!error && (!loadout || !materials) && <Loading label="Loading CS:GO loadout data" />}
      {loadout && materials && (
        <>
          {tab === "game" && <SimulatorGame loadout={loadout} materials={materials} />}
          {tab === "mechanics" && <MechanicsPanel data={loadout} />}
          {tab === "slots" && <SlotsPanel data={loadout} />}
        </>
      )}
    </div>
  );
}
