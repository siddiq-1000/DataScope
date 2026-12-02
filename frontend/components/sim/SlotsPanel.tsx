"use client";

import { useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { LoadoutFile, LoadoutGear, LoadoutGrenade, LoadoutWeapon, Side } from "@/lib/types";
import { toMeters } from "@/lib/ballistics";
import { labelOf } from "@/components/sim/MechanicsPanel";
import { Note, Panel, Segmented, SideBadge, Stat } from "@/components/ui";

const PRIMARY_GROUPS = ["SMGs", "Rifles", "Heavy"] as const;
const ARMOR_IDS = ["kevlar", "assaultsuit"] as const;
type ArmorId = (typeof ARMOR_IDS)[number];

type Selection = {
  primary: string | null;
  secondary: string | null;
  armor: ArmorId | null;
  kit: boolean;
  taser: boolean;
  grenades: Record<string, number>;
};

function money(value: number): string {
  return `$${value.toLocaleString("en-US")}`;
}

function ItemMeta({ children }: { children: React.ReactNode }) {
  return <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">{children}</div>;
}

function SideList({ sides }: { sides: Side[] }) {
  return <span className="inline-flex gap-1">{sides.map((side) => <SideBadge key={side} side={side} />)}</span>;
}

function WeaponCard({ weapon, checked, onChange, quantity }: { weapon: LoadoutWeapon; checked?: boolean; onChange?: (checked: boolean) => void; quantity?: React.ReactNode }) {
  const isKnife = weapon.weapon_type === "Knife";
  return <label className={`block rounded-lg border px-3 py-2.5 transition ${checked ? "border-neon-blue/60 bg-neon-blue/10" : "border-ink-600/60 bg-ink-850/55 hover:border-ink-500"}`}>
    <div className="flex items-start gap-2">
      {onChange && <input type="checkbox" className="mt-1 shrink-0" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} />}
      <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="font-medium text-slate-100">{labelOf(weapon.id)}</span><span className="num text-neon-blue">{weapon.price ? money(weapon.price) : "FREE"}</span></span><ItemMeta><SideList sides={weapon.sides} /><span>{isKnife ? "knife" : `+${weapon.kill_award} award`}</span>{weapon.clip_size !== null && weapon.clip_size > 0 ? <span>{weapon.clip_size} / {weapon.reserve_ammo ?? 0} ammo</span> : null}{quantity}</ItemMeta></span>
    </div>
  </label>;
}

function GrenadeCard({ grenade, count, onChange, max }: { grenade: LoadoutGrenade; count: number; onChange: (value: number) => void; max: number }) {
  return <div className={`rounded-lg border px-3 py-2.5 transition ${count ? "border-neon-purple/60 bg-neon-purple/10" : "border-ink-600/60 bg-ink-850/55"}`}><div className="flex items-start justify-between gap-2"><div><div className="font-medium text-slate-100">{labelOf(grenade.id)}</div><ItemMeta><SideList sides={grenade.sides} /><span>{money(grenade.price)}</span><span>+{grenade.kill_award} award</span></ItemMeta></div><div className="flex items-center gap-1 rounded-md border border-ink-500/70 bg-ink-900/60 p-1"><button type="button" aria-label={`Remove ${labelOf(grenade.id)}`} className="rounded p-1 text-slate-500 hover:bg-ink-700 hover:text-white disabled:opacity-30" disabled={count === 0} onClick={() => onChange(Math.max(0, count - 1))}><Minus className="h-3 w-3" /></button><span className="num min-w-5 text-center text-xs text-slate-100">{count}</span><button type="button" aria-label={`Add ${labelOf(grenade.id)}`} className="rounded p-1 text-neon-blue hover:bg-neon-blue/15 disabled:opacity-30" disabled={count >= max} onClick={() => onChange(Math.min(max, count + 1))}><Plus className="h-3 w-3" /></button></div></div></div>;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 flex items-center gap-2"><div className="h-px flex-1 bg-ink-600/70" /><div className="font-mono text-[10px] uppercase tracking-[0.2em] text-neon-blue/70">{children}</div><div className="h-px flex-1 bg-ink-600/70" /></div>;
}

function EquipmentCard({ gear, checked, onChange }: { gear: LoadoutGear; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className={`block rounded-lg border px-3 py-2.5 transition ${checked ? "border-neon-green/60 bg-neon-green/10" : "border-ink-600/60 bg-ink-850/55 hover:border-ink-500"}`}><div className="flex items-center gap-2"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><span className="flex-1 font-medium text-slate-100">{labelOf(gear.id)}</span><span className="num text-neon-green">{money(gear.price)}</span></div><ItemMeta><SideList sides={gear.sides} /></ItemMeta></label>;
}

export function SlotsPanel({ data }: { data: LoadoutFile }) {
  const [side, setSide] = useState<Side>("T");
  const [moneyLimit, setMoneyLimit] = useState(data.rules.max_money);
  const [selection, setSelection] = useState<Selection>({ primary: null, secondary: null, armor: null, kit: false, taser: false, grenades: {} });

  const availableWeapons = useMemo(() => data.weapons.filter((weapon) => weapon.sides.includes(side)), [data.weapons, side]);
  const availableGrenades = useMemo(() => data.grenades.filter((grenade) => grenade.sides.includes(side)), [data.grenades, side]);
  const availableGear = useMemo(() => data.gear.filter((gear) => gear.sides.includes(side)), [data.gear, side]);
  const primaryByGroup = useMemo(() => Object.fromEntries(PRIMARY_GROUPS.map((group) => [group, availableWeapons.filter((weapon) => weapon.slot === "primary" && weapon.menu_group === group)])) as Record<(typeof PRIMARY_GROUPS)[number], LoadoutWeapon[]>, [availableWeapons]);
  const pistols = availableWeapons.filter((weapon) => weapon.slot === "secondary" && weapon.menu_group === "Pistols");
  const melee = availableWeapons.filter((weapon) => weapon.slot === "melee" && (weapon.id === "knife" || weapon.id === "knife_t"));
  const taser = availableWeapons.find((weapon) => weapon.id === "taser");
  const objective = availableWeapons.find((weapon) => weapon.id === "c4");
  const armorGear = availableGear.filter((gear) => gear.id === "kevlar" || gear.id === "assaultsuit");
  const defuser = availableGear.find((gear) => gear.id === "defuser");

  const grenadeTotal = Object.values(selection.grenades).reduce((sum, count) => sum + count, 0);
  const flashCount = selection.grenades.flashbang ?? 0;
  const fireCount = (selection.grenades.molotov ?? 0) + (selection.grenades.incgrenade ?? 0);
  const invalid: string[] = [];
  if (grenadeTotal > data.rules.grenade_limit_total) invalid.push(`Grenades exceed the ${data.rules.grenade_limit_total}-item limit.`);
  if (flashCount > data.rules.grenade_limit_flashbang) invalid.push(`Flashbangs exceed the ${data.rules.grenade_limit_flashbang}-item limit.`);
  if (fireCount > 1) invalid.push("Molotov and incendiary share one fire-grenade slot.");

  const selectedPrimary = data.weapons.find((weapon) => weapon.id === selection.primary);
  const selectedSecondary = data.weapons.find((weapon) => weapon.id === selection.secondary);
  const selectedArmor = data.gear.find((gear) => gear.id === selection.armor);
  const kitCost = selection.kit && defuser ? defuser.price : 0;
  const grenadeCost = data.grenades.reduce((sum, grenade) => sum + grenade.price * (selection.grenades[grenade.id] ?? 0), 0);
  const totalCost = (selectedPrimary?.price ?? 0) + (selectedSecondary?.price ?? 0) + (selectedArmor?.price ?? 0) + kitCost + grenadeCost + (selection.taser && taser ? taser.price : 0);
  const remaining = moneyLimit - totalCost;
  const maxRemaining = data.rules.max_money - totalCost;
  const defaultIds = data.rules.default_loadout[side] ?? [];
  const defaults = defaultIds.map((id) => labelOf(id)).join(" + ");

  const setGrenade = (id: string, value: number) => {
    const otherTotal = grenadeTotal - (selection.grenades[id] ?? 0);
    const hardMax = id === "flashbang" ? data.rules.grenade_limit_flashbang : data.rules.grenade_limit_default;
    const available = Math.max(0, data.rules.grenade_limit_total - otherTotal);
    setSelection((current) => ({ ...current, grenades: { ...current.grenades, [id]: Math.max(0, Math.min(hardMax, available, value)) } }));
  };

  const setSideAndReset = (nextSide: Side) => {
    setSide(nextSide);
    setSelection((current) => ({ ...current, primary: null, secondary: null, armor: null, kit: false, taser: false, grenades: {} }));
  };

  return <div className="space-y-5">
    <header><div className="eyebrow">Simulator · inventory topology</div><h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Slots & loadout</h1><p className="mt-1 max-w-3xl text-sm text-slate-400">Everything available in CS:GO weapon, grenade and equipment slots, arranged like a compact buy menu.</p></header>

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.8fr)]">
      <div className="space-y-5">
        <Panel title="Side loadout" eyebrow="Inventory slots" actions={<Segmented options={[{ value: "T" as const, label: "Terrorist" }, { value: "CT" as const, label: "Counter-Terrorist" }]} value={side} onChange={setSideAndReset} />}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-neon-blue/25 bg-neon-blue/5 p-3"><div className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500">Default loadout</div><div className="mt-1 text-sm text-slate-100">{defaults || "No default items"}</div>{side === "CT" && <div className="mt-1 text-[10px] text-slate-500">Pistol choice: {data.rules.ct_pistol_choice.map(labelOf).join(" / ")}</div>}</div>
            <div className="grid grid-cols-2 gap-2"><Stat label="Start money" value={money(data.rules.start_money)} accent="amber" /><Stat label="Max money" value={money(data.rules.max_money)} accent="green" /></div>
          </div>
        </Panel>

        <Panel title="In-game loadout" eyebrow={`${side} buy menu`}>
          <div className="space-y-5">
            <div><SectionTitle>Slot 1 · Primary</SectionTitle><div className="space-y-4">{PRIMARY_GROUPS.map((group) => <div key={group}><div className="mb-2 font-mono text-[10px] uppercase tracking-[0.15em] text-slate-500">{group}</div><div className="grid gap-2 md:grid-cols-2">{primaryByGroup[group].map((weapon) => <WeaponCard key={weapon.id} weapon={weapon} checked={selection.primary === weapon.id} onChange={(checked) => setSelection((current) => ({ ...current, primary: checked ? weapon.id : current.primary }))} />)}</div>{primaryByGroup[group].length === 0 && <div className="text-[11px] text-slate-600">No {group.toLowerCase()} available for {side}.</div>}</div>)}</div></div>

            <div><SectionTitle>Slot 2 · Secondary · Pistols</SectionTitle><div className="grid gap-2 md:grid-cols-2">{pistols.map((weapon) => <WeaponCard key={weapon.id} weapon={weapon} checked={selection.secondary === weapon.id} onChange={(checked) => setSelection((current) => ({ ...current, secondary: checked ? weapon.id : current.secondary }))} />)}</div></div>

            <div><SectionTitle>Slot 3 · Melee</SectionTitle><div className="grid gap-2 md:grid-cols-2">{melee.map((weapon) => <WeaponCard key={weapon.id} weapon={weapon} />)}{taser && <WeaponCard weapon={taser} checked={selection.taser} onChange={(checked) => setSelection((current) => ({ ...current, taser: checked }))} />}</div><Note>Knife is always carried for free. Zeus x27 shares the knife slot key 3, costs {money(taser?.price ?? 200)}, has no reserve ammo and is a one-shot within its {taser ? `${taser.range} units / ${toMeters(taser.range).toFixed(1)} m` : "short"} range.</Note></div>

            <div><SectionTitle>Slot 4 · Grenades</SectionTitle><div className="grid gap-2 md:grid-cols-2">{availableGrenades.map((grenade) => { const hardMax = grenade.id === "flashbang" ? data.rules.grenade_limit_flashbang : data.rules.grenade_limit_default; return <GrenadeCard key={grenade.id} grenade={grenade} count={selection.grenades[grenade.id] ?? 0} max={hardMax} onChange={(value) => setGrenade(grenade.id, value)} />; })}</div><div className="mt-3 text-[10px] leading-relaxed text-slate-500">Limit: {data.rules.grenade_limit_total} total, up to {data.rules.grenade_limit_flashbang} flashbangs and {data.rules.grenade_limit_default} of each other type. Molotov is T-only; incendiary is CT-only; they share the fire slot.</div></div>

            <div><SectionTitle>Slot 5 · Objective</SectionTitle>{objective ? <div className="rounded-lg border border-neon-amber/30 bg-neon-amber/5 px-3 py-2.5"><div className="flex items-center justify-between"><span className="font-medium text-slate-100">{labelOf(objective.id)}</span><span className="num text-neon-amber">T only · cannot be bought</span></div><ItemMeta><SideList sides={objective.sides} /><span>carried by the Terrorist default loadout</span><span>+{objective.kill_award} award if the objective is detonated</span></ItemMeta></div> : <div className="text-[11px] text-slate-600">C4 is not carried by the CT side.</div>}</div>

            <div><SectionTitle>Equipment</SectionTitle><div className="grid gap-2 md:grid-cols-3">{armorGear.map((gear) => <EquipmentCard key={gear.id} gear={gear} checked={selection.armor === gear.id} onChange={(checked) => setSelection((current) => ({ ...current, armor: checked ? gear.id as ArmorId : null }))} />)}{defuser && <EquipmentCard gear={defuser} checked={selection.kit} onChange={(checked) => setSelection((current) => ({ ...current, kit: checked }))} />}</div><div className="mt-3 text-[10px] leading-relaxed text-slate-500">Kevlar grants 100 body armor; Kevlar + Helmet adds head protection. The Defuse Kit is CT-only and shortens a defuse from 10 s to 5 s under the CS:GO rule.</div></div>
          </div>
        </Panel>
      </div>

      <div className="space-y-5 xl:sticky xl:top-5 xl:self-start">
        <Panel title="Full buy calculator" eyebrow={`${side} purchase planner`}>
          <div className="space-y-4">
            <label className="block"><span className="field-label"><span>Money available</span><span className="text-slate-500">max {money(data.rules.max_money)}</span></span><input className="input" type="number" min={0} max={data.rules.max_money} step={50} value={moneyLimit} onChange={(event) => setMoneyLimit(Math.max(0, Math.min(data.rules.max_money, Number(event.target.value) || 0)))} /></label>
            <div className="grid grid-cols-2 gap-2"><Stat label="Build cost" value={money(totalCost)} accent="blue" /><Stat label="Remaining" value={money(remaining)} accent={remaining < 0 ? "red" : "green"} /></div>
            <div className={`rounded-lg border px-3 py-2.5 ${remaining < 0 || invalid.length ? "border-neon-red/40 bg-neon-red/5" : "border-neon-green/30 bg-neon-green/5"}`}><div className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500">Validation</div>{invalid.length ? <ul className="mt-1 space-y-1 text-[11px] text-neon-red">{invalid.map((message) => <li key={message}>· {message}</li>)}</ul> : remaining < 0 ? <div className="mt-1 text-[11px] text-neon-red">Over budget by {money(Math.abs(remaining))}.</div> : <div className="mt-1 text-[11px] text-neon-green">Valid purchase within the selected budget.</div>}</div>
            <div className="space-y-1 border-t border-ink-700/60 pt-3 font-mono text-[10px] text-slate-500"><div className="flex justify-between"><span>vs {money(data.rules.max_money)} max</span><span className={maxRemaining < 0 ? "text-neon-red" : "text-slate-300"}>{maxRemaining < 0 ? `over ${money(Math.abs(maxRemaining))}` : `${money(maxRemaining)} left`}</span></div><div className="flex justify-between"><span>Grenades</span><span className={grenadeTotal >= data.rules.grenade_limit_total ? "text-neon-amber" : "text-slate-300"}>{grenadeTotal} / {data.rules.grenade_limit_total}</span></div><div className="flex justify-between"><span>Flashbangs</span><span className="text-slate-300">{flashCount} / {data.rules.grenade_limit_flashbang}</span></div></div>
            <div className="space-y-1.5 border-t border-ink-700/60 pt-3 text-[11px] text-slate-400"><div className="flex justify-between"><span>Primary</span><span className="text-slate-200">{selectedPrimary ? `${labelOf(selectedPrimary.id)} · ${money(selectedPrimary.price)}` : "—"}</span></div><div className="flex justify-between"><span>Secondary</span><span className="text-slate-200">{selectedSecondary ? `${labelOf(selectedSecondary.id)} · ${money(selectedSecondary.price)}` : "—"}</span></div><div className="flex justify-between"><span>Armor / kit</span><span className="text-slate-200">{selectedArmor ? labelOf(selectedArmor.id) : "none"}{selection.kit ? " + kit" : ""}</span></div><div className="flex justify-between"><span>Zeus</span><span className="text-slate-200">{selection.taser ? money(taser?.price ?? 0) : "—"}</span></div></div>
          </div>
        </Panel>
        <Panel title="Slot rules" eyebrow="CS:GO defaults"><div className="space-y-2 text-[11px] leading-relaxed text-slate-500"><p><span className="text-slate-300">1 primary</span> occupies Slot 1; SMGs, rifles (including snipers) and heavy weapons live there.</p><p><span className="text-slate-300">1 secondary</span> occupies Slot 2; pistols are side-filtered, and CTs can choose USP-S or P2000 in the default loadout.</p><p><span className="text-slate-300">Grenades</span> share the grenade inventory, with a four-item cap. This calculator enforces per-type limits as you add items.</p><p><span className="text-slate-300">C4</span> is assigned to T side and is not a buy-menu item. Knives are free and always present.</p></div></Panel>
      </div>
    </div>
  </div>;
}
