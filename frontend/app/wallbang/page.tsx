"use client";

import { useEffect, useMemo, useState } from "react";
import { Ban, ChevronRight, Plus, Trash2, Waves } from "lucide-react";
import { api } from "@/lib/api";
import type { Hitgroup, Material, Weapon } from "@/lib/types";
import { HITGROUPS, rangeFalloff, shotsToKill, timeToKillMs, wallbang } from "@/lib/ballistics";
import { weaponScenario } from "@/lib/labs";
import { Panel, Segmented, Slider, Toggle, Stat, Note, Loading, ErrorBox } from "@/components/ui";
import { SendToPredictor } from "@/components/SendToPredictor";

interface LayerConfig {
  materialId: string;
  thickness: number;
}

export default function WallbangLabPage() {
  const [weapons, setWeapons] = useState<Weapon[] | null>(null);
  const [materials, setMaterials] = useState<Material[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [weaponId, setWeaponId] = useState("awp");
  const [hitgroup, setHitgroup] = useState<Hitgroup>("chest");
  const [distance, setDistance] = useState(8);
  const [armor, setArmor] = useState(true);
  const [helmet, setHelmet] = useState(true);
  const [layers, setLayers] = useState<LayerConfig[]>([
    { materialId: "concrete", thickness: 6 },
    { materialId: "wood", thickness: 3 },
  ]);

  useEffect(() => {
    Promise.all([api.weapons(), api.materials()])
      .then(([w, m]) => {
        setWeapons(w.weapons ?? []);
        setMaterials(m.materials ?? []);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const weapon = weapons?.find((w) => w.id === weaponId) ?? weapons?.[0];

  const resolved = useMemo(() => {
    if (!materials) return [];
    return layers
      .map((l) => ({ material: materials.find((m) => m.id === l.materialId), thicknessCm: l.thickness }))
      .filter((l): l is { material: Material; thicknessCm: number } => Boolean(l.material));
  }, [layers, materials]);

  const result = useMemo(
    () => (weapon ? wallbang(weapon, resolved, hitgroup, distance, armor, helmet) : null),
    [weapon, resolved, hitgroup, distance, armor, helmet],
  );

  if (error) return <ErrorBox message={error} />;
  if (!weapons || !materials || !weapon || !result) return <Loading label="Loading material data…" />;

  const shots = shotsToKill(result.damageAfter || 1);
  const lab = weaponScenario(weapon, result.damageAfter * 2);

  return (
    <div className="space-y-5">
      <header>
        <div className="eyebrow">Lab 04 · Penetration model</div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Wallbang Lab</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Stack up to three surfaces, set thickness in centimetres, and see how much damage survives each layer — and
          where the bullet stops.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-4">
          <Panel title="Shot" eyebrow="Weapon & target">
            <label className="block">
              <span className="field-label">Weapon</span>
              <select className="select" value={weapon.id} onChange={(e) => setWeaponId(e.target.value)}>
                {weapons.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} · penetration {w.penetration}
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-4">
              <span className="field-label">Hitgroup</span>
              <Segmented
                options={HITGROUPS.map((h) => ({ value: h.id, label: h.label }))}
                value={hitgroup}
                onChange={setHitgroup}
              />
            </div>

            <div className="mt-4">
              <Slider label="Distance" value={distance} min={1} max={35} onChange={setDistance} format={(v) => `${v} m`} />
            </div>

            <div className="mt-2 space-y-2">
              <Toggle checked={armor} onChange={setArmor} label="Target armor" />
              <Toggle checked={helmet} onChange={setHelmet} label="Target helmet" />
            </div>
          </Panel>

          <Panel
            title="Surfaces"
            eyebrow={`${layers.length} layer${layers.length === 1 ? "" : "s"}`}
            actions={
              layers.length < 3 ? (
                <button
                  className="btn-ghost px-2 py-1"
                  onClick={() => setLayers([...layers, { materialId: "sheetrock", thickness: 2 }])}
                >
                  <Plus className="h-3 w-3" /> Layer
                </button>
              ) : undefined
            }
          >
            <div className="space-y-3">
              {layers.map((layer, i) => (
                <div key={i} className="rounded-lg border border-ink-600/60 bg-ink-850/50 p-2.5">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500">Layer {i + 1}</span>
                    {layers.length > 1 && (
                      <button className="text-slate-600 hover:text-neon-red" onClick={() => setLayers(layers.filter((_, j) => j !== i))}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <select
                    className="select py-1.5 text-xs"
                    value={layer.materialId}
                    onChange={(e) => setLayers(layers.map((l, j) => (j === i ? { ...l, materialId: e.target.value } : l)))}
                  >
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <div className="mt-2">
                    <Slider
                      label="Thickness"
                      value={layer.thickness}
                      min={0.2}
                      max={40}
                      step={0.2}
                      onChange={(v) => setLayers(layers.map((l, j) => (j === i ? { ...l, thickness: v } : l)))}
                      format={(v) => `${v} cm`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-4 xl:col-span-8">
          <Panel
            title="Penetration trace"
            eyebrow={`${weapon.name} · ${result.damageBefore} dmg before surfaces`}
            actions={
              <span className={`chip ${result.blocked ? "border-neon-red/40 text-neon-red" : "border-neon-green/40 text-neon-green"}`}>
                {result.blocked ? "blocked" : "passes"}
              </span>
            }
          >
            <div className="flex flex-col gap-2 md:flex-row md:items-stretch">
              <div className="flex flex-1 flex-col justify-center rounded-lg border border-ink-600/70 bg-ink-850/60 p-3">
                <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">Muzzle</div>
                <div className="mt-1 font-mono text-2xl text-white">{result.damageBefore}</div>
                <div className="font-mono text-[10px] text-slate-500">power {weapon.penetration}</div>
              </div>

              {result.steps.map((step) => (
                <div key={step.index} className="flex flex-1 items-center gap-2">
                  <ChevronRight className="hidden h-4 w-4 shrink-0 text-slate-600 md:block" />
                  <div
                    className={`flex-1 rounded-lg border p-3 ${
                      step.blocked ? "border-neon-red/40 bg-neon-red/[0.06]" : "border-ink-600/70 bg-ink-850/60"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">
                        {step.material.name}
                      </span>
                      {step.blocked && <Ban className="h-3.5 w-3.5 text-neon-red" />}
                    </div>
                    <div className="mt-1 font-mono text-2xl text-white">{step.damageAfter}</div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {step.thicknessCm} cm · cost {step.cost}
                    </div>
                    <div className="mt-1 font-mono text-[9px] text-slate-600">
                      power {step.powerBefore} → {step.powerAfter}
                    </div>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-ink-700">
                      <div
                        className={step.blocked ? "h-full bg-neon-red" : "h-full bg-gradient-to-r from-neon-blue to-neon-purple"}
                        style={{ width: `${Math.max(2, (step.damageAfter / Math.max(1, result.damageBefore)) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}

              <div className="flex flex-1 items-center gap-2">
                <ChevronRight className="hidden h-4 w-4 shrink-0 text-slate-600 md:block" />
                <div className="flex-1 rounded-lg border border-neon-amber/30 bg-neon-amber/[0.06] p-3">
                  <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-neon-amber/80">Target</div>
                  <div className="mt-1 font-mono text-2xl text-white">{result.damageAfter}</div>
                  <div className="font-mono text-[10px] text-slate-500">
                    {result.blocked ? "no damage" : `${shots} shots to kill`}
                  </div>
                  <div className="mt-1 font-mono text-[9px] text-slate-600">
                    TTK {result.blocked ? "—" : `${timeToKillMs(weapon, shots)} ms`}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Surfaces" value={layers.length} accent="blue" />
              <Stat label="Final damage" value={result.damageAfter} accent={result.blocked ? "red" : "green"} />
              <Stat label="Weapon power" value={weapon.penetration} unit="/ 3" accent="purple" />
              <Stat label="Range falloff" value={`${(rangeFalloff(weapon, distance) * 100).toFixed(0)}%`} accent="amber" />
            </div>

            <div className="mt-3">
              <Note>
                Simplified model: cost = thickness ÷ (8 × penetration modifier); a layer passes while the weapon&apos;s
                penetration budget covers the cost. Damage is multiplied by damage_modifier^(thickness ÷ 6) and by the
                remaining budget.
              </Note>
            </div>
          </Panel>

          <div className="grid gap-4 md:grid-cols-2">
            <Panel title="Material modifiers" eyebrow="surfaceproperties_cs.txt" bodyClassName="p-0">
              <div className="max-h-[260px] overflow-auto">
                <table className="table-hud">
                  <thead className="sticky top-0 bg-ink-800">
                    <tr>
                      <th>Material</th>
                      <th className="text-right">Penetration</th>
                      <th className="text-right">Damage kept</th>
                    </tr>
                  </thead>
                  <tbody>
                    {materials.map((m) => (
                      <tr key={m.id} className={resolved.some((l) => l.material.id === m.id) ? "bg-neon-purple/5" : ""}>
                        <td className="text-slate-300">{m.name}</td>
                        <td className="num text-right text-slate-400">{m.penetration_modifier}</td>
                        <td className="num text-right text-slate-400">{(m.damage_modifier * 100).toFixed(0)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <SendToPredictor
              state={lab.scenario}
              baseline={lab.baseline}
              source="Wallbang Lab"
              summary={`${lab.summary} ${result.blocked ? "The wall stops the bullet." : `${shots} shots needed after the wall.`}`}
            />
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-ink-600/60 bg-ink-800/50 px-4 py-3 text-[11px] text-slate-500">
        <Waves className="mt-0.5 h-4 w-4 shrink-0 text-neon-amber" />
        Values are read from the shipped CS:GO surface file. Thickness is not stored per map brush, so the lab treats
        it as a user-controlled parameter.
      </div>
    </div>
  );
}
