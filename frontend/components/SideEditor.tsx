"use client";

import clsx from "clsx";
import type { Side, SideState, Weapon } from "@/lib/types";
import { GRENADE_LABELS, GRENADE_IDS } from "@/lib/scenario";
import { Slider } from "./ui";
import { WeaponPicker } from "./WeaponPicker";

export function SideEditor({
  side,
  state,
  onChange,
  weapons,
}: {
  side: Side;
  state: SideState;
  onChange: (patch: Partial<SideState>) => void;
  weapons: Weapon[];
}) {
  const alive = state.players_alive;
  const maxHp = alive * 100;
  const setAlive = (n: number) => {
    onChange({
      players_alive: n,
      health: Math.min(state.health ?? n * 100, n * 100),
      armor: Math.min(state.armor ?? n * 100, n * 100),
      helmets: Math.min(state.helmets ?? n, n),
      defuse_kits: side === "CT" ? Math.min(state.defuse_kits, n) : 0,
    });
  };

  return (
    <div className="rounded-xl border border-ink-600/60 bg-ink-900/50 p-3.5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={clsx("h-2 w-2 rounded-full", side === "CT" ? "bg-neon-blue" : "bg-neon-amber")} />
          <span className={clsx("font-mono text-[11px] font-semibold tracking-[0.18em]", side === "CT" ? "text-neon-blue" : "text-neon-amber")}>
            {side === "CT" ? "COUNTER-TERRORISTS" : "TERRORISTS"}
          </span>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">
          {alive} alive · {state.money.toLocaleString()}$
        </span>
      </div>

      <div className="mb-3 flex items-center gap-1.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setAlive(i + 1)}
            aria-label={`${i + 1} players alive`}
            className={clsx(
              "h-6 flex-1 rounded-sm border transition",
              i < alive
                ? side === "CT"
                  ? "border-neon-blue/50 bg-neon-blue/30"
                  : "border-neon-amber/50 bg-neon-amber/30"
                : "border-ink-600 bg-ink-800",
            )}
          />
        ))}
        <button
          type="button"
          onClick={() => setAlive(0)}
          className="ml-1 rounded border border-ink-600 px-1.5 py-0.5 font-mono text-[9px] text-slate-500 hover:text-neon-red"
        >
          0
        </button>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
        <Slider
          label="Team HP"
          value={state.health ?? maxHp}
          min={0}
          max={Math.max(100, maxHp)}
          step={5}
          onChange={(v) => onChange({ health: v })}
          format={(v) => `${v}/${maxHp}`}
        />
        <Slider
          label="Team armor"
          value={state.armor ?? 0}
          min={0}
          max={Math.max(100, maxHp)}
          step={5}
          onChange={(v) => onChange({ armor: v })}
          format={(v) => `${v}`}
        />
        <Slider
          label="Helmets"
          value={state.helmets ?? 0}
          min={0}
          max={5}
          onChange={(v) => onChange({ helmets: v })}
          format={(v) => `${v}`}
        />
        <Slider
          label="Team money"
          value={state.money}
          min={0}
          max={16000}
          step={50}
          onChange={(v) => onChange({ money: v })}
          format={(v) => `$${v.toLocaleString()}`}
        />
        {side === "CT" && (
          <Slider
            label="Defuse kits"
            value={state.defuse_kits}
            min={0}
            max={5}
            onChange={(v) => onChange({ defuse_kits: v })}
            format={(v) => `${v}`}
          />
        )}
      </div>

      <div className="mt-3 border-t border-ink-700/60 pt-3">
        <WeaponPicker value={state.weapons} onChange={(weaponsValue) => onChange({ weapons: weaponsValue })} weapons={weapons} side={side} />
      </div>

      <div className="mt-3 border-t border-ink-700/60 pt-3">
        <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">Grenades</div>
        <div className="grid grid-cols-3 gap-1.5">
          {GRENADE_IDS.map((gid) => {
            const count = state.grenades[gid] ?? 0;
            return (
              <div
                key={gid}
                className={clsx(
                  "flex items-center justify-between rounded-md border px-1.5 py-1 font-mono text-[9px]",
                  count > 0
                    ? side === "CT"
                      ? "border-neon-blue/30 bg-neon-blue/10 text-slate-200"
                      : "border-neon-amber/30 bg-neon-amber/10 text-slate-200"
                    : "border-ink-700 bg-ink-850 text-slate-600",
                )}
              >
                <span>{GRENADE_LABELS[gid]}</span>
                <span className="flex items-center gap-0.5">
                  <button type="button" onClick={() => onChange({ grenades: { ...state.grenades, [gid]: Math.max(0, count - 1) } })} className="px-0.5 hover:text-white">
                    −
                  </button>
                  <span className="w-2.5 text-center">{count}</span>
                  <button type="button" onClick={() => onChange({ grenades: { ...state.grenades, [gid]: Math.min(5, count + 1) } })} className="px-0.5 hover:text-white">
                    +
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
