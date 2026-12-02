"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { Hitgroup, LoadoutFile, LoadoutWeapon, Side } from "@/lib/types";
import {
  mechanicsRow,
  reloadSeconds,
  toMeters,
  type MechanicsRow,
} from "@/lib/ballistics";
import { Note, Panel, Segmented, SideBadge, Slider, Stat } from "@/components/ui";

export const WEAPON_LABELS: Record<string, string> = {
  ak47: "AK-47",
  aug: "AUG",
  awp: "AWP",
  bizon: "PP-Bizon",
  cz75auto: "CZ75-Auto",
  deagle: "Desert Eagle",
  elite: "Dual Berettas",
  famas: "FAMAS",
  fiveseven: "Five-SeveN",
  g3sg1: "G3SG1",
  galilar: "Galil AR",
  glock: "Glock-18",
  m249: "M249",
  m4a1s: "M4A1-S",
  m4a4: "M4A4",
  mac10: "MAC-10",
  mag7: "MAG-7",
  mp5sd: "MP5-SD",
  mp7: "MP7",
  mp9: "MP9",
  negev: "Negev",
  nova: "Nova",
  p2000: "P2000",
  p250: "P250",
  p90: "P90",
  r8revolver: "R8 Revolver",
  sawedoff: "Sawed-Off",
  scar20: "SCAR-20",
  sg553: "SG 553",
  ssg08: "SSG 08",
  tec9: "Tec-9",
  ump45: "UMP-45",
  usps: "USP-S",
  xm1014: "XM1014",
  taser: "Zeus x27",
  knife: "Knife (CT)",
  knife_t: "Knife (T)",
  c4: "C4 Explosive",
  hegrenade: "HE Grenade",
  flashbang: "Flashbang",
  smokegrenade: "Smoke Grenade",
  molotov: "Molotov",
  incgrenade: "Incendiary Grenade",
  decoy: "Decoy Grenade",
  kevlar: "Kevlar Vest",
  assaultsuit: "Kevlar + Helmet",
  defuser: "Defuse Kit",
};

export function labelOf(id: string): string {
  return WEAPON_LABELS[id] ?? id.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export const WEAPON_CLASS_LABEL: Record<string, string> = {
  Pistol: "Pistol",
  SubMachinegun: "SMG",
  Rifle: "Rifle",
  SniperRifle: "Sniper rifle",
  Shotgun: "Shotgun",
  Machinegun: "Machine gun",
  Knife: "Knife",
  Taser: "Zeus",
  C4: "C4",
};

const EXCLUDED_IDS = new Set(["knife", "knife_t", "taser", "c4"]);
const RIFLE_IDS = ["ak47", "m4a4", "m4a1s", "galilar", "famas", "aug", "sg553"];

type ClassFilter = "all" | "light" | "pistols" | "smgs" | "rifles" | "snipers" | "heavy";
type ArmorFilter = "none" | "kevlar" | "helmet";
type SortKey =
  | "price"
  | "killAward"
  | "clip"
  | "reserve"
  | "totalAmmo"
  | "rpm"
  | "magDumpSeconds"
  | "reload"
  | "damagePerMag"
  | "armorPenPct"
  | "head"
  | "chest"
  | "stomach"
  | "leg"
  | "stkChest"
  | "ttkChestMs"
  | "speed";

const CLASS_OPTIONS: { value: ClassFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "light", label: "Light" },
  { value: "pistols", label: "Pistols" },
  { value: "smgs", label: "SMGs" },
  { value: "rifles", label: "Rifles" },
  { value: "snipers", label: "Snipers" },
  { value: "heavy", label: "Heavy" },
];

const ARMOR_OPTIONS: { value: ArmorFilter; label: string }[] = [
  { value: "none", label: "No armor" },
  { value: "kevlar", label: "Kevlar" },
  { value: "helmet", label: "Kevlar + Helmet" },
];

const TOOLTIP_STYLE = {
  background: "#0a1020",
  border: "1px solid #1d2a48",
  borderRadius: 8,
  fontSize: 11,
};

function modeOf(weapon: LoadoutWeapon): string {
  if (weapon.has_burst_mode) return "burst";
  return weapon.full_auto ? "auto" : "semi";
}

function fmtNumber(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return "∞";
  return value.toFixed(digits);
}

function fmtShots(value: number): string {
  return Number.isFinite(value) ? String(value) : "∞";
}

function classMatches(weapon: LoadoutWeapon, filter: ClassFilter): boolean {
  switch (filter) {
    case "light":
      return weapon.weapon_type === "Pistol" || weapon.weapon_type === "SubMachinegun";
    case "pistols":
      return weapon.weapon_type === "Pistol";
    case "smgs":
      return weapon.weapon_type === "SubMachinegun";
    case "rifles":
      return weapon.weapon_type === "Rifle";
    case "snipers":
      return weapon.weapon_type === "SniperRifle";
    case "heavy":
      return weapon.weapon_type === "Shotgun" || weapon.weapon_type === "Machinegun";
    default:
      return true;
  }
}

function sortValue(row: MechanicsRow, key: SortKey): number {
  switch (key) {
    case "price":
      return row.weapon.price;
    case "killAward":
      return row.weapon.kill_award;
    case "clip":
      return row.weapon.clip_size ?? 0;
    case "reserve":
      return row.weapon.reserve_ammo ?? 0;
    case "reload":
      return reloadSeconds(row.weapon).seconds;
    case "stkChest":
    case "ttkChestMs":
      return Number.isFinite(row[key]) ? row[key] : Number.MAX_SAFE_INTEGER;
    default:
      return row[key];
  }
}

function bestClass(rows: MechanicsRow[], key: SortKey, value: number): string {
  if (!rows.length) return "";
  const values = rows.map((row) => sortValue(row, key));
  const best = key === "price" || key === "reload" || key === "stkChest" || key === "ttkChestMs" ? Math.min(...values) : Math.max(...values);
  return value === best ? "text-neon-green" : "";
}

function SideBadges({ weapon }: { weapon: LoadoutWeapon }) {
  return (
    <span className="ml-2 inline-flex gap-1">
      {weapon.sides.map((side) => (
        <SideBadge key={side} side={side} />
      ))}
    </span>
  );
}

function SortButton({ label, active, direction, onClick }: { label: string; active: boolean; direction: "asc" | "desc"; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-left hover:text-slate-200">
      {label}
      {active ? direction === "asc" ? <ArrowUp className="h-3 w-3 text-neon-blue" /> : <ArrowDown className="h-3 w-3 text-neon-blue" /> : <ArrowUpDown className="h-3 w-3 opacity-40" />}
    </button>
  );
}

function ChartEmpty({ children }: { children: string }) {
  return <div className="flex h-full min-h-[210px] items-center justify-center font-mono text-[10px] uppercase tracking-[0.14em] text-slate-600">{children}</div>;
}

export function MechanicsPanel({ data }: { data: LoadoutFile }) {
  const [classFilter, setClassFilter] = useState<ClassFilter>("all");
  const [sideFilter, setSideFilter] = useState<"ALL" | Side>("ALL");
  const [distance, setDistance] = useState(0);
  const [armorFilter, setArmorFilter] = useState<ArmorFilter>("kevlar");
  const [sortKey, setSortKey] = useState<SortKey>("price");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");

  const armorPoints = armorFilter === "none" ? 0 : 100;
  const helmet = armorFilter === "helmet";

  const rows = useMemo(() => {
    const filtered = data.weapons
      .filter((weapon) => !EXCLUDED_IDS.has(weapon.id))
      .filter((weapon) => sideFilter === "ALL" || weapon.sides.includes(sideFilter))
      .filter((weapon) => classMatches(weapon, classFilter))
      .map((weapon) => mechanicsRow(weapon, distance, armorPoints > 0, helmet));
    return filtered.sort((a, b) => {
      const delta = sortValue(a, sortKey) - sortValue(b, sortKey);
      return (sortDirection === "asc" ? 1 : -1) * (delta || labelOf(a.weapon.id).localeCompare(labelOf(b.weapon.id)));
    });
  }, [armorPoints, classFilter, data.weapons, distance, helmet, sideFilter, sortDirection, sortKey]);

  const ammoData = useMemo(
    () => [...rows].sort((a, b) => b.totalAmmo - a.totalAmmo).map((row) => ({ name: labelOf(row.weapon.id), mag: row.weapon.clip_size ?? 0, reserve: row.weapon.reserve_ammo ?? 0 })),
    [rows],
  );
  const rifleData = useMemo(
    () => rows.filter((row) => row.weapon.weapon_type === "Rifle" || row.weapon.weapon_type === "SniperRifle").map((row) => ({ name: labelOf(row.weapon.id), damage: row.damagePerMag, dump: Number(row.magDumpSeconds.toFixed(2)) })),
    [rows],
  );
  const scatterData = useMemo(
    () => rows.filter((row) => Number.isFinite(row.ttkChestMs)).map((row) => ({ x: row.weapon.price, y: row.ttkChestMs, name: labelOf(row.weapon.id) })),
    [rows],
  );

  const rifles = useMemo(
    () => data.weapons.filter((weapon) => RIFLE_IDS.includes(weapon.id) && (sideFilter === "ALL" || weapon.sides.includes(sideFilter))).map((weapon) => mechanicsRow(weapon, distance, armorPoints > 0, helmet)),
    [armorPoints, data.weapons, distance, helmet, sideFilter],
  );

  const mostAmmo = rows.reduce<MechanicsRow | null>((best, row) => (!best || row.totalAmmo > best.totalAmmo ? row : best), null);
  const biggestMag = rows.reduce<MechanicsRow | null>((best, row) => (!best || (row.weapon.clip_size ?? 0) > (best.weapon.clip_size ?? 0) ? row : best), null);
  const fastestFire = rows.reduce<MechanicsRow | null>((best, row) => (!best || row.rpm > best.rpm ? row : best), null);
  const fastestTtk = rows.reduce<MechanicsRow | null>((best, row) => (!best || row.ttkChestMs < best.ttkChestMs ? row : best), null);
  const cheapestOneTap = rows.filter((row) => row.oneTapHead).reduce<MechanicsRow | null>((best, row) => (!best || row.weapon.price < best.weapon.price ? row : best), null);
  const fastestMovement = rows.reduce<MechanicsRow | null>((best, row) => (!best || row.speed > best.speed ? row : best), null);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDirection((direction) => (direction === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDirection("desc");
    }
  };

  const tableHeader = (label: string, key: SortKey, align = "text-right") => (
    <th className={align}>
      <SortButton label={label} active={sortKey === key} direction={sortDirection} onClick={() => toggleSort(key)} />
    </th>
  );

  return (
    <div className="space-y-5">
      <header>
        <div className="eyebrow">Simulator · CS:GO final loadout</div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Weapon mechanics</h1>
        <p className="mt-1 max-w-4xl text-sm text-slate-400">
          Compare every usable gun in the CS:GO final pre-CS2 build: ammunition, fire rate, damage, time to kill, movement and buy-menu tradeoffs.
        </p>
      </header>

      <Note>
        Dataset: CS:GO final build <span className="font-mono text-slate-400">items_game.txt</span>, not CS2. Source: {data.meta.source_url ? <a className="text-neon-blue underline decoration-neon-blue/30 underline-offset-2" href={data.meta.source_url} target="_blank" rel="noreferrer">SteamTracking</a> : "shipped items_game.txt"}. DataScope uses simplified approximations: damage falloff = damage × range_modifier^(distance/500), the CS:GO armor rule, head = weapon multiplier, stomach ×1.25, chest/arms ×1, legs ×0.75 and never armored. Reload values are animation-class approximations from <span className="font-mono text-slate-400">reloadSeconds</span>; the ≈ marker is intentional.
      </Note>

      <Panel title="Filters" eyebrow="Scenario controls">
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr_1.2fr]">
          <div>
            <div className="field-label"><span>Buy class</span><span>{rows.length} guns</span></div>
            <Segmented options={CLASS_OPTIONS} value={classFilter} onChange={setClassFilter} />
          </div>
          <div>
            <div className="field-label"><span>Side</span></div>
            <Segmented options={[{ value: "ALL" as const, label: "All" }, { value: "T" as const, label: "T" }, { value: "CT" as const, label: "CT" }]} value={sideFilter} onChange={setSideFilter} />
          </div>
          <div>
            <div className="field-label"><span>Target armor</span></div>
            <Segmented options={ARMOR_OPTIONS} value={armorFilter} onChange={setArmorFilter} />
          </div>
        </div>
        <div className="mt-4 max-w-xl">
          <Slider label="Distance" value={distance} min={0} max={3000} step={50} onChange={setDistance} format={(value) => `${value} units · ${toMeters(value).toFixed(1)} m`} hint="Source units; 39.37 units = 1 m. Damage is evaluated at this range." />
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel title="Which weapons carry the most ammo" eyebrow="Magazine + reserve" className="xl:col-span-1" bodyClassName="p-3">
          {ammoData.length ? <div className="h-[360px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={ammoData} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 12 }}><CartesianGrid stroke="#1d2a48" strokeDasharray="3 3" horizontal={false} /><XAxis type="number" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={{ stroke: "#1d2a48" }} tickLine={false} /><YAxis type="category" dataKey="name" width={82} tick={{ fill: "#94a3b8", fontSize: 9 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "rgba(56,189,248,0.06)" }} /><Bar dataKey="mag" stackId="ammo" fill="#38bdf8" name="Magazine" isAnimationActive={false} /><Bar dataKey="reserve" stackId="ammo" fill="#a78bfa" name="Reserve" isAnimationActive={false} /></BarChart></ResponsiveContainer></div> : <ChartEmpty>No guns match these filters</ChartEmpty>}
        </Panel>
        <Panel title="How much a rifle can shoot" eyebrow="Damage per magazine + dump time" className="xl:col-span-1" bodyClassName="p-3">
          {rifleData.length ? <div className="h-[360px]"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={rifleData} margin={{ top: 4, right: 12, bottom: 30, left: -12 }}><CartesianGrid stroke="#1d2a48" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" angle={-28} textAnchor="end" interval={0} height={56} tick={{ fill: "#94a3b8", fontSize: 9 }} axisLine={{ stroke: "#1d2a48" }} tickLine={false} /><YAxis yAxisId="damage" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} /><YAxis yAxisId="time" orientation="right" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={TOOLTIP_STYLE} /><Bar yAxisId="damage" dataKey="damage" fill="#38bdf8" radius={[3, 3, 0, 0]} name="Damage / mag" isAnimationActive={false} /><Line yAxisId="time" type="monotone" dataKey="dump" stroke="#fbbf24" strokeWidth={2} dot={{ r: 2 }} name="Dump seconds" /></ComposedChart></ResponsiveContainer></div> : <ChartEmpty>No rifles match this side</ChartEmpty>}
        </Panel>
        <Panel title="TTK vs price" eyebrow="Chest · current armor" className="xl:col-span-1" bodyClassName="p-3">
          {scatterData.length ? <div className="h-[360px]"><ResponsiveContainer width="100%" height="100%"><ScatterChart margin={{ top: 10, right: 14, bottom: 10, left: -8 }}><CartesianGrid stroke="#1d2a48" strokeDasharray="3 3" /><XAxis type="number" dataKey="x" name="Price" unit="$" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={{ stroke: "#1d2a48" }} tickLine={false} /><YAxis type="number" dataKey="y" name="TTK" unit=" ms" tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} /><Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={TOOLTIP_STYLE} formatter={(value: number, name: string) => [name === "y" ? `${value} ms` : `$${value}`, name === "y" ? "TTK" : "Price"]} /><Scatter name="Guns" data={scatterData} fill="#a78bfa" /></ScatterChart></ResponsiveContainer></div> : <ChartEmpty>No finite TTK values</ChartEmpty>}
        </Panel>
      </div>

      <Panel title="Quick best-for" eyebrow="Live from filtered guns">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          <Stat label="Most total ammo" value={mostAmmo ? labelOf(mostAmmo.weapon.id) : "—"} hint={mostAmmo ? `${mostAmmo.totalAmmo} rounds` : undefined} accent="blue" />
          <Stat label="Biggest magazine" value={biggestMag ? labelOf(biggestMag.weapon.id) : "—"} hint={biggestMag ? `${biggestMag.weapon.clip_size ?? 0} rounds` : undefined} accent="purple" />
          <Stat label="Fastest fire" value={fastestFire ? labelOf(fastestFire.weapon.id) : "—"} unit={fastestFire ? `${Math.round(fastestFire.rpm)} RPM` : undefined} accent="amber" />
          <Stat label="Fastest chest TTK" value={fastestTtk ? labelOf(fastestTtk.weapon.id) : "—"} unit={fastestTtk && Number.isFinite(fastestTtk.ttkChestMs) ? `${fastestTtk.ttkChestMs} ms` : undefined} accent="green" />
          <Stat label="Cheapest one-tap" value={cheapestOneTap ? labelOf(cheapestOneTap.weapon.id) : "None"} unit={cheapestOneTap ? `$${cheapestOneTap.weapon.price}` : undefined} accent="red" />
          <Stat label="Fastest movement" value={fastestMovement ? labelOf(fastestMovement.weapon.id) : "—"} unit={fastestMovement ? `${fastestMovement.speed} u/s` : undefined} accent="slate" />
        </div>
      </Panel>

      <Panel title="Weapon mechanics" eyebrow={`${rows.length} filtered guns · click headers to sort`} bodyClassName="p-0">
        <div className="max-h-[600px] overflow-auto">
          <table className="table-hud min-w-[1540px] text-[11px]">
            <thead className="sticky top-0 z-20 bg-ink-800"><tr>
              <th className="sticky left-0 z-30 min-w-[190px] bg-ink-800">Weapon</th>
              {tableHeader("Price", "price")}{tableHeader("Award", "killAward")}{tableHeader("Mag", "clip")}{tableHeader("Reserve", "reserve")}{tableHeader("Total", "totalAmmo")}{tableHeader("Fire rate", "rpm")}{tableHeader("Dump", "magDumpSeconds")}{tableHeader("Reload", "reload")}{tableHeader("Dmg / mag", "damagePerMag")}{tableHeader("Armor pen", "armorPenPct")}
              <th className="text-right">Head</th><th className="text-right">Chest</th><th className="text-right">Stomach</th><th className="text-right">Legs</th>{tableHeader("STK chest", "stkChest")}{tableHeader("TTK chest", "ttkChestMs")}<th className="text-right">1-tap head</th>{tableHeader("Move", "speed")}<th className="text-right">Scoped</th>
            </tr></thead>
            <tbody>
              {rows.map((row) => {
                const reload = reloadSeconds(row.weapon);
                const clip = row.weapon.clip_size ?? 0;
                const reserve = row.weapon.reserve_ammo ?? 0;
                return <tr key={row.weapon.id}>
                  <td className="sticky left-0 z-10 bg-ink-800/95"><div className="font-medium text-slate-100">{labelOf(row.weapon.id)}<SideBadges weapon={row.weapon} /></div><div className="mt-0.5 font-mono text-[9px] uppercase text-slate-500">{WEAPON_CLASS_LABEL[row.weapon.weapon_type] ?? row.weapon.weapon_type} · {modeOf(row.weapon)}</div></td>
                  <td className={`num text-right ${bestClass(rows, "price", row.weapon.price)}`}>${row.weapon.price}</td><td className={`num text-right ${bestClass(rows, "killAward", row.weapon.kill_award)}`}>${row.weapon.kill_award}</td><td className={`num text-right ${bestClass(rows, "clip", clip)}`}>{clip || "—"}</td><td className={`num text-right ${bestClass(rows, "reserve", reserve)}`}>{reserve || "—"}</td><td className={`num text-right ${bestClass(rows, "totalAmmo", row.totalAmmo)}`}>{row.totalAmmo || "—"}</td><td className={`num text-right ${bestClass(rows, "rpm", row.rpm)}`}>{Math.round(row.rpm)} <span className="text-[9px] text-slate-600">{modeOf(row.weapon)}</span></td><td className={`num text-right ${bestClass(rows, "magDumpSeconds", row.magDumpSeconds)}`}>{fmtNumber(row.magDumpSeconds, 2)} s</td><td className={`num text-right ${bestClass(rows, "reload", reload.seconds)}`}>≈{reload.seconds.toFixed(1)} s{reload.perShell ? <span className="block text-[9px] text-slate-600">/ shell</span> : null}</td><td className={`num text-right ${bestClass(rows, "damagePerMag", row.damagePerMag)}`}>{row.damagePerMag}</td><td className={`num text-right ${bestClass(rows, "armorPenPct", row.armorPenPct)}`}>{row.armorPenPct}%</td><td className="num text-right">{row.head}</td><td className="num text-right">{row.chest}</td><td className="num text-right">{row.stomach}</td><td className="num text-right">{row.leg}</td><td className={`num text-right ${bestClass(rows, "stkChest", row.stkChest)}`}>{fmtShots(row.stkChest)}</td><td className={`num text-right ${bestClass(rows, "ttkChestMs", row.ttkChestMs)}`}>{Number.isFinite(row.ttkChestMs) ? `${row.ttkChestMs} ms` : "∞"}</td><td className="text-right">{row.oneTapHead ? <span className="text-neon-green">yes</span> : <span className="text-slate-600">no</span>}</td><td className={`num text-right ${bestClass(rows, "speed", row.speed)}`}>{row.speed} <span className="text-[9px] text-slate-600">({row.speedPct}%)</span></td><td className="num text-right">{row.scopedSpeed ? `${row.scopedSpeed} u/s` : "—"}</td>
                </tr>;
              })}
            </tbody>
          </table>
          {!rows.length && <div className="p-8 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-slate-600">No guns match these filters</div>}
        </div>
      </Panel>

      <Panel title="Rifle breakdown" eyebrow="Continuous fire excludes reloads">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {rifles.map((row) => {
            const weapon = row.weapon;
            const totalSeconds = row.totalAmmo > 0 ? (row.totalAmmo - 1) * weapon.cycle_time : 0;
            const fullMags = weapon.clip_size ? Math.floor(row.totalAmmo / weapon.clip_size) : 0;
            const special = [weapon.has_silencer ? "silencer" : "", weapon.has_burst_mode ? "burst mode" : "", weapon.zoom_levels > 0 ? `${weapon.zoom_levels} zoom level${weapon.zoom_levels > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ") || "standard pattern";
            return <div key={weapon.id} className="rounded-lg border border-ink-600/60 bg-ink-850/60 p-3"><div className="flex items-start justify-between gap-2"><div><div className="font-semibold text-slate-100">{labelOf(weapon.id)}</div><div className="mt-1 flex gap-1">{weapon.sides.map((side) => <SideBadge key={side} side={side} />)}</div></div><div className="num text-right text-neon-blue">${weapon.price}<div className="text-[9px] text-slate-600">+${weapon.kill_award} award</div></div></div><div className="mt-3 grid grid-cols-2 gap-2 text-[10px]"><div><span className="text-slate-600">Ammo</span><div className="num text-slate-200">{weapon.clip_size ?? 0} / {weapon.reserve_ammo ?? 0}</div></div><div><span className="text-slate-600">Full mags</span><div className="num text-slate-200">{fullMags}</div></div><div><span className="text-slate-600">Empty mag</span><div className="num text-slate-200">{row.magDumpSeconds.toFixed(2)} s</div></div><div><span className="text-slate-600">All ammo</span><div className="num text-slate-200">{totalSeconds.toFixed(1)} s</div></div><div><span className="text-slate-600">Damage / mag</span><div className="num text-slate-200">{row.damagePerMag}</div></div><div><span className="text-slate-600">STK head / chest</span><div className="num text-slate-200">{fmtShots(row.stkHead)} / {fmtShots(row.stkChest)}</div></div></div><div className="mt-3 border-t border-ink-700/60 pt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">{special}</div></div>;
          })}
        </div>
        {!rifles.length && <div className="py-5 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-slate-600">No listed rifles are available for this side</div>}
      </Panel>

      <p className="font-mono text-[10px] leading-relaxed text-slate-600">All damage columns include weapon bullets/pellets. Legs are never armored in the approximation; chest TTK assumes 100 HP and applies armor consumption shot by shot. A scoped-speed value is shown only where the source data provides an alternate speed.</p>
    </div>
  );
}
