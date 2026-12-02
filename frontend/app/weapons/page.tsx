"use client";

import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Crosshair, Search, Shield, ShieldOff } from "lucide-react";
import { api } from "@/lib/api";
import type { Hitgroup, Weapon } from "@/lib/types";
import {
  HITGROUPS,
  armorDamage,
  burstDamage,
  rangeFalloff,
  shotsToKill,
  timeToKillMs,
} from "@/lib/ballistics";
import { weaponScenario } from "@/lib/labs";
import { Panel, Segmented, Slider, Toggle, Note, Loading, ErrorBox } from "@/components/ui";
import { BodyDiagram } from "@/components/BodyDiagram";
import { SendToPredictor } from "@/components/SendToPredictor";

const CATEGORIES = [
  { value: "all", label: "All" },
  { value: "rifle", label: "Rifles" },
  { value: "pistol", label: "Pistols" },
  { value: "smg", label: "SMGs" },
  { value: "sniper", label: "Snipers" },
  { value: "shotgun", label: "Shotguns" },
  { value: "machinegun", label: "Heavy" },
];

export default function WeaponLabPage() {
  const [weapons, setWeapons] = useState<Weapon[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState("ak47");
  const [hitgroup, setHitgroup] = useState<Hitgroup>("chest");
  const [armor, setArmor] = useState(true);
  const [helmet, setHelmet] = useState(true);
  const [distance, setDistance] = useState(10);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    api
      .weapons()
      .then((d) => setWeapons(d.weapons ?? []))
      .catch((e: Error) => setError(e.message));
  }, []);

  const weapon = weapons?.find((w) => w.id === selectedId) ?? weapons?.[0];

  const filtered = useMemo(() => {
    if (!weapons) return [];
    return weapons.filter(
      (w) => (category === "all" || w.category === category) && w.name.toLowerCase().includes(query.toLowerCase()),
    );
  }, [weapons, category, query]);

  const damage = weapon ? burstDamage(weapon, hitgroup, distance, armor, helmet) : 0;
  const shots = shotsToKill(damage);
  const ttk = weapon ? timeToKillMs(weapon, shots) : 0;
  const falloff = weapon ? rangeFalloff(weapon, distance) : 1;

  const hitData = weapon
    ? HITGROUPS.map((h) => ({
        name: h.label,
        damage: burstDamage(weapon, h.id, distance, armor, h.id === "head" ? helmet : false),
        current: h.id === hitgroup,
      }))
    : [];

  const ranking = useMemo(() => {
    if (!weapons) return [];
    return [...weapons]
      .map((w) => {
        const dmg = burstDamage(w, hitgroup, distance, armor, helmet);
        return { w, dmg, shots: shotsToKill(dmg), ttk: timeToKillMs(w, shotsToKill(dmg)) };
      })
      .sort((a, b) => b.dmg - a.dmg);
  }, [weapons, hitgroup, distance, armor, helmet]);

  const lab = weapon ? weaponScenario(weapon, damage * 2) : null;

  if (error) return <ErrorBox message={error} />;
  if (!weapons || !weapon) return <Loading label="Loading weapon data…" />;

  return (
    <div className="space-y-5">
      <header>
        <div className="eyebrow">Lab 02 · Damage model</div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Weapon Lab</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Pick a weapon, click a hitbox, then tune armor, helmet and distance. Damage uses base damage, the CS:GO
          hitgroup multiplier, armor ratio and range falloff.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-4">
          <Panel title="Arsenal" eyebrow={`${weapons.length} weapons`} bodyClassName="p-3 sm:p-4">
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-600" />
              <input className="input pl-8" placeholder="Search weapons…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <div className="mb-2 flex flex-wrap gap-1">
              {CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  onClick={() => setCategory(c.value)}
                  className={`rounded px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] transition ${
                    category === c.value ? "bg-neon-purple/15 text-neon-purple" : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="max-h-[360px] space-y-1 overflow-y-auto pr-1">
              {filtered.map((w) => {
                const active = w.id === weapon.id;
                const dmg = burstDamage(w, hitgroup, distance, armor, helmet);
                return (
                  <button
                    key={w.id}
                    onClick={() => setSelectedId(w.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition ${
                      active ? "border-neon-purple/50 bg-neon-purple/10" : "border-transparent hover:border-ink-600 hover:bg-ink-750/60"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className={`font-mono text-[11px] ${active ? "text-white" : "text-slate-300"}`}>{w.name}</span>
                      <span className="font-mono text-[9px] text-slate-600">${w.price}</span>
                    </span>
                    <span className={`font-mono text-[11px] ${active ? "text-neon-purple" : "text-slate-500"}`}>{dmg}</span>
                  </button>
                );
              })}
              {filtered.length === 0 && <div className="py-6 text-center text-[11px] text-slate-600">No weapon matches.</div>}
            </div>
          </Panel>

          <Panel title="Conditions" eyebrow="Armor & range">
            <div className="space-y-2">
              <Toggle checked={armor} onChange={setArmor} label="Target has armor" hint={armor ? "Kevlar applied" : "No armor"} />
              <Toggle checked={helmet} onChange={setHelmet} label="Target has helmet" hint="Headshots reduced by armor ratio" />
            </div>
            <div className="mt-4">
              <Slider label="Distance" value={distance} min={1} max={35} onChange={setDistance} format={(v) => `${v} m`} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-ink-600/60 bg-ink-850/60 px-2.5 py-2">
                <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">Range falloff</div>
                <div className="font-mono text-sm text-slate-200">{(falloff * 100).toFixed(1)}%</div>
              </div>
              <div className="rounded-lg border border-ink-600/60 bg-ink-850/60 px-2.5 py-2">
                <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">Penetration</div>
                <div className="font-mono text-sm text-slate-200">{weapon.penetration}/3</div>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.1em] text-slate-600">
              {armor ? <Shield className="h-3 w-3 text-neon-blue" /> : <ShieldOff className="h-3 w-3" />}
              {weapon.name} · {weapon.rpm} rpm · {weapon.clip_size} rounds
            </div>
          </Panel>
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:col-span-8">
          <Panel title="Hit location" eyebrow="Click a zone" bodyClassName="p-3">
            <BodyDiagram selected={hitgroup} onSelect={setHitgroup} />
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {HITGROUPS.map((h) => (
                <button
                  key={h.id}
                  onClick={() => setHitgroup(h.id)}
                  className={`rounded px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] ${
                    hitgroup === h.id ? "bg-neon-purple/20 text-neon-purple" : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  {h.label} ×{h.id === "head" ? "4" : h.id === "stomach" ? "1.25" : h.id === "leg" ? "0.75" : "1"}
                </button>
              ))}
            </div>
          </Panel>

          <Panel
            title="Result"
            eyebrow={`${weapon.name} → ${hitgroup}`}
            actions={<span className="chip border-neon-purple/40 text-neon-purple">{weapon.category}</span>}
          >
            <div className="flex items-end justify-between">
              <div>
                <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-slate-500">Damage per shot</div>
                <div className="font-mono text-5xl text-white">{damage}</div>
                <div className="mt-1 font-mono text-[10px] text-slate-500">
                  {weapon.pellets > 1 ? `${weapon.pellets} pellets × ${damage / weapon.pellets} dmg` : `base ${weapon.base_damage} · armor ratio ${weapon.armor_ratio}`}
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-slate-500">Shots to kill</div>
                <div className="font-mono text-3xl text-neon-purple">{shots}</div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {[
                ["TTK (100 HP)", `${ttk} ms`],
                ["Armor damage / hit", `${armorDamage(weapon, hitgroup, distance) * weapon.pellets}`],
                ["Falloff at range", `${(falloff * 100).toFixed(1)}%`],
                ["RPM", `${weapon.rpm}`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-ink-600/60 bg-ink-850/60 px-2.5 py-2">
                  <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">{k}</div>
                  <div className="font-mono text-sm text-slate-200">{v}</div>
                </div>
              ))}
            </div>

            <div className="mt-4 h-[170px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hitData} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
                  <XAxis dataKey="name" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={{ stroke: "#1d2a48" }} tickLine={false} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(167,139,250,0.06)" }}
                    contentStyle={{ background: "#0a1020", border: "1px solid #1d2a48", borderRadius: 8, fontSize: 11 }}
                  />
                  <Bar dataKey="damage" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                    {hitData.map((d) => (
                      <Cell key={d.name} fill={d.current ? "#a78bfa" : "#38bdf8"} fillOpacity={d.current ? 0.95 : 0.45} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <Note>Damage is floored per pellet. Helmet only matters for headshots; armor applies the weapon&apos;s armor ratio × 0.5.</Note>
          </Panel>
        </div>
      </div>

      <Panel title="Weapon ranking" eyebrow={`${hitgroup} · ${armor ? "armor" : "no armor"} · ${distance} m`} bodyClassName="p-0">
        <div className="max-h-[420px] overflow-auto">
          <table className="table-hud">
            <thead className="sticky top-0 bg-ink-800">
              <tr>
                <th>#</th>
                <th>Weapon</th>
                <th>Class</th>
                <th className="text-right">Price</th>
                <th className="text-right">Damage</th>
                <th className="text-right">Shots</th>
                <th className="text-right">TTK</th>
                <th className="text-right">RPM</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map((row, i) => (
                <tr key={row.w.id} onClick={() => setSelectedId(row.w.id)} className="cursor-pointer">
                  <td className="font-mono text-[10px] text-slate-600">{String(i + 1).padStart(2, "0")}</td>
                  <td className={row.w.id === weapon.id ? "text-neon-purple" : "text-slate-200"}>{row.w.name}</td>
                  <td className="font-mono text-[10px] uppercase text-slate-500">{row.w.category}</td>
                  <td className="num text-right text-slate-500">${row.w.price}</td>
                  <td className="num text-right text-slate-100">{row.dmg}</td>
                  <td className="num text-right">{row.shots}</td>
                  <td className="num text-right text-slate-500">{row.ttk} ms</td>
                  <td className="num text-right text-slate-500">{row.w.rpm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {lab && (
        <div className="grid gap-5 lg:grid-cols-2">
          <SendToPredictor state={lab.scenario} baseline={lab.baseline} source="Weapon Lab" summary={lab.summary} />
          <Panel title="About these numbers" eyebrow="Provenance">
            <ul className="space-y-2 text-[11px] leading-relaxed text-slate-500">
              <li>· Base damage, armor ratio, range modifier, penetration and fire rate come from the CS:GO 1.35.4.4 weapon script dump in <span className="font-mono text-slate-400">weapons.json</span>.</li>
              <li>· Hitgroup multipliers: head ×4, stomach ×1.25, chest/arms ×1, legs ×0.75.</li>
              <li>· Formulas are simplified approximations and live in one shared module (<span className="font-mono text-slate-400">lib/ballistics.ts</span>), used by all labs.</li>
              <li>· MP5-SD is not in that data version; it is still accepted by the predictor.</li>
            </ul>
          </Panel>
        </div>
      )}
    </div>
  );
}
