"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Target } from "lucide-react";
import { api } from "@/lib/api";
import type { Hitgroup, Stance, Weapon } from "@/lib/types";
import { HITGROUPS, damagePerShot, simulateShots } from "@/lib/ballistics";
import { weaponScenario } from "@/lib/labs";
import { Panel, Segmented, Slider, Stat, Toggle, Note, Loading, ErrorBox } from "@/components/ui";
import { Heatmap } from "@/components/Heatmap";
import { SendToPredictor } from "@/components/SendToPredictor";

const STANCE_OPTIONS: { value: Stance; label: string }[] = [
  { value: "stand", label: "Stand" },
  { value: "crouch", label: "Crouch" },
  { value: "move", label: "Move" },
  { value: "jump", label: "Jump" },
];

const GROUP_COLOR: Record<string, string> = {
  head: "#fb7185",
  chest: "#38bdf8",
  stomach: "#a78bfa",
  arm: "#34d399",
  leg: "#fbbf24",
  miss: "#334155",
};

export default function AccuracyLabPage() {
  const [weapons, setWeapons] = useState<Weapon[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [weaponId, setWeaponId] = useState("ak47");
  const [stance, setStance] = useState<Stance>("stand");
  const [distance, setDistance] = useState(25);
  const [shots, setShots] = useState(250);
  const [seed, setSeed] = useState(1337);
  const [armor, setArmor] = useState(true);
  const [helmet, setHelmet] = useState(true);

  useEffect(() => {
    api
      .weapons()
      .then((d) => setWeapons(d.weapons ?? []))
      .catch((e: Error) => setError(e.message));
  }, []);

  const weapon = weapons?.find((w) => w.id === weaponId) ?? weapons?.[0];

  const sim = useMemo(
    () => (weapon ? simulateShots(weapon, stance, distance, shots, seed) : null),
    [weapon, stance, distance, shots, seed],
  );

  const expectedDamage = useMemo(() => {
    if (!weapon || !sim) return 0;
    return HITGROUPS.reduce((sum, h) => {
      const dmg = damagePerShot(weapon, h.id, distance, armor, helmet);
      return sum + (sim.counts[h.id] / shots) * dmg;
    }, 0);
  }, [weapon, sim, distance, armor, helmet, shots]);

  if (error) return <ErrorBox message={error} />;
  if (!weapons || !weapon || !sim) return <Loading label="Loading weapon data…" />;

  const pct = (n: number) => `${((n / shots) * 100).toFixed(1)}%`;
  const lab = weaponScenario(weapon, expectedDamage * 3);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="eyebrow">Lab 03 · Spread simulation</div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Accuracy Lab</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Fire {shots} seeded shots into a target plane at {distance} m. The cone comes from the weapon&apos;s
            inaccuracy values for the chosen stance; each dot is one bullet.
          </p>
        </div>
        <button className="btn-ghost" onClick={() => setSeed((s) => s + 1)}>
          <RefreshCw className="h-3.5 w-3.5" /> Reshoot
        </button>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-3">
          <Panel title="Setup" eyebrow="Weapon & stance">
            <label className="block">
              <span className="field-label">Weapon</span>
              <select className="select" value={weapon.id} onChange={(e) => setWeaponId(e.target.value)}>
                {weapons.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} · {w.rpm} rpm
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-4">
              <span className="field-label">Stance</span>
              <Segmented options={STANCE_OPTIONS} value={stance} onChange={setStance} />
            </div>

            <div className="mt-4 space-y-1">
              <Slider label="Distance" value={distance} min={2} max={35} onChange={setDistance} format={(v) => `${v} m`} />
              <Slider label="Shots" value={shots} min={50} max={500} step={25} onChange={setShots} format={(v) => `${v}`} />
            </div>

            <div className="mt-3 space-y-2">
              <Toggle checked={armor} onChange={setArmor} label="Target armor" />
              <Toggle checked={helmet} onChange={setHelmet} label="Target helmet" />
            </div>
          </Panel>

          <div className="grid grid-cols-2 gap-2">
            <Stat label="Cone angle" value={sim.coneDeg.toFixed(2)} unit="°" accent="purple" />
            <Stat label="Accuracy" value={`${(sim.accuracy * 100).toFixed(1)}%`} accent="green" />
            <Stat label="Headshots" value={pct(sim.counts.head)} accent="red" />
            <Stat label="Expected dmg" value={expectedDamage.toFixed(1)} unit="/shot" accent="amber" />
          </div>
        </div>

        <Panel title="Shot heatmap" eyebrow={`${weapon.name} · ${STANCE_OPTIONS.find((s) => s.value === stance)?.label}`} className="lg:col-span-5" bodyClassName="p-3">
          <Heatmap points={sim.points} height={430} />
          <div className="mt-2 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.12em] text-slate-600">
            <span>Density: low → high</span>
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-10 rounded-full bg-gradient-to-r from-neon-blue via-neon-purple to-neon-amber" />
            </span>
            <span>{shots} shots · seed {seed}</span>
          </div>
        </Panel>

        <div className="space-y-4 lg:col-span-4">
          <Panel title="Hit distribution" eyebrow="Share of shots">
            <div className="space-y-2.5">
              {[...HITGROUPS.map((h) => h.id), "miss" as const].map((g) => {
                const count = sim.counts[g] ?? 0;
                const share = (count / shots) * 100;
                const label = g === "miss" ? "Miss" : HITGROUPS.find((h) => h.id === g)?.label;
                return (
                  <div key={g}>
                    <div className="mb-1 flex justify-between font-mono text-[10px]">
                      <span className="text-slate-400">{label}</span>
                      <span className="text-slate-300">
                        {share.toFixed(1)}% <span className="text-slate-600">({count})</span>
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-ink-700">
                      <div className="h-full rounded-full" style={{ width: `${share}%`, background: GROUP_COLOR[g] }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel title="Weapon profile" eyebrow="Inaccuracy (script units)">
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-[10px]">
              {Object.entries(weapon.inaccuracy).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-ink-700/50 py-1">
                  <span className="uppercase text-slate-500">{k}</span>
                  <span className="text-slate-300">{v}</span>
                </div>
              ))}
            </div>
            <div className="mt-3">
              <Note>
                Bullets are sampled uniformly inside the stance cone (half-angle in degrees). The target is a simplified
                front-facing silhouette; counts outside it are misses.
              </Note>
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SendToPredictor
          state={lab.scenario}
          baseline={lab.baseline}
          source="Accuracy Lab"
          summary={`${lab.summary} Expected damage from 3 accurate hits: ${(expectedDamage * 3).toFixed(0)}.`}
        />
        <Panel title="Model notes" eyebrow="Simulation">
          <div className="flex items-start gap-3">
            <Target className="mt-0.5 h-5 w-5 shrink-0 text-neon-green" />
            <p className="text-[11px] leading-relaxed text-slate-500">
              The heatmap uses the same shared <span className="font-mono text-slate-400">simulateShots</span> function
              as the weapon ranking. Jump spread is approximated because the script stores jump/land values as
              coefficients, not degrees — see the verification notes for details.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
