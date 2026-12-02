"use client";
import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import type { LoadoutFile, Side } from "@/lib/types";
import type { Inventory } from "@/lib/sim/weapons";
import { labelOf } from "./MechanicsPanel";

interface Item {
  id: string;
  price: number;
  sub: string;
  award: number | null;
  sides: Side[];
}

const COLUMNS = ["Pistols", "SMGs", "Rifles", "Heavy", "Grenades", "Gear"] as const;

export function BuyMenu({
  data,
  side,
  money,
  inv,
  onBuy,
  onSell,
  onClose,
}: {
  data: LoadoutFile;
  side: Side;
  money: number;
  inv: Inventory;
  onBuy: (id: string) => { ok: boolean; reason?: string };
  onSell: (slot: "primary" | "secondary" | "grenades") => void;
  onClose: () => void;
}) {
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [, force] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape" || e.code === "KeyB") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const columns = useMemo(() => {
    const out: Record<(typeof COLUMNS)[number], Item[]> = { Pistols: [], SMGs: [], Rifles: [], Heavy: [], Grenades: [], Gear: [] };
    for (const w of data.weapons) {
      if (w.menu_group === "Knife" || w.menu_group === "Objective") continue;
      const col = w.menu_group === "Gear" ? "Gear" : (w.menu_group as (typeof COLUMNS)[number]);
      out[col]?.push({
        id: w.id,
        price: w.price,
        sub: w.clip_size ? `${w.clip_size}/${w.reserve_ammo} · ${w.damage} dmg` : `${w.range} u range`,
        award: w.kill_award,
        sides: w.sides,
      });
    }
    for (const g of data.grenades) out.Grenades.push({ id: g.id, price: g.price, sub: `${g.damage} dmg`, award: g.kill_award, sides: g.sides });
    for (const g of data.gear) out.Gear.push({ id: g.id, price: g.price, sub: g.id === "defuser" ? "defuse 5 s instead of 10 s" : "100 armor", award: null, sides: g.sides });
    for (const k of COLUMNS) out[k].sort((a, b) => a.price - b.price);
    return out;
  }, [data]);

  const owned = (id: string) =>
    inv.primary?.weapon.id === id ||
    inv.secondary?.weapon.id === id ||
    (id === "taser" && !!inv.taser) ||
    (id === "kevlar" && inv.armor >= 100) ||
    (id === "assaultsuit" && inv.helmet) ||
    (id === "defuser" && inv.defuser) ||
    inv.grenades.includes(id);

  const buy = (id: string) => {
    const res = onBuy(id);
    setMessage({ text: res.ok ? `Bought ${labelOf(id)}` : res.reason ?? "Cannot buy", ok: res.ok });
    force((n) => n + 1);
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" onClick={onClose}>
      <div
        className="max-h-full w-full max-w-6xl overflow-auto rounded-xl border border-ink-600 bg-ink-900/95 p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div>
            <div className="eyebrow">Buy menu · {side === "T" ? "Terrorists" : "Counter-Terrorists"}</div>
            <div className="text-lg font-semibold text-white">
              {Number.isFinite(money) ? `$${money.toLocaleString()}` : "Unlimited money (training)"}
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <span className="chip">Grenades {inv.grenades.length}/{data.rules.grenade_limit_total}</span>
            <span className="chip">Flash max {data.rules.grenade_limit_flashbang}</span>
            <button className="chip hover:text-white" onClick={() => (onSell("primary"), force((n) => n + 1))}>
              Drop primary
            </button>
            <button className="chip hover:text-white" onClick={() => (onSell("grenades"), force((n) => n + 1))}>
              Drop grenades
            </button>
            <button
              onClick={onClose}
              className="flex items-center gap-1 rounded-lg border border-ink-500 bg-ink-800 px-3 py-1.5 text-sm text-white hover:border-neon-blue"
            >
              <X className="h-4 w-4" /> Close (B / Esc)
            </button>
          </div>
        </div>
        {message && (
          <div className={clsx("mb-3 rounded-md px-3 py-1.5 text-sm", message.ok ? "bg-neon-green/10 text-neon-green" : "bg-neon-red/10 text-neon-red")}>
            {message.text}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {COLUMNS.map((col) => (
            <div key={col}>
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">{col}</div>
              <div className="space-y-1.5">
                {columns[col].map((it) => {
                  const wrongSide = !it.sides.includes(side);
                  const poor = Number.isFinite(money) && it.price > money;
                  const have = owned(it.id);
                  return (
                    <button
                      key={it.id}
                      disabled={wrongSide}
                      onClick={() => buy(it.id)}
                      className={clsx(
                        "w-full rounded-lg border px-2.5 py-2 text-left transition",
                        wrongSide
                          ? "cursor-not-allowed border-ink-700 bg-ink-900 opacity-35"
                          : have
                            ? "border-neon-green/50 bg-neon-green/10"
                            : poor
                              ? "border-ink-700 bg-ink-850 opacity-60"
                              : "border-ink-600 bg-ink-850 hover:border-neon-blue hover:bg-neon-blue/10",
                      )}
                      title={wrongSide ? `${it.sides.join("/")} only` : undefined}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[13px] font-medium text-slate-100">{labelOf(it.id)}</span>
                        <span className={clsx("font-mono text-[12px]", poor ? "text-neon-red" : "text-neon-green")}>${it.price}</span>
                      </div>
                      <div className="mt-0.5 flex justify-between font-mono text-[10px] text-slate-500">
                        <span>{it.sub}</span>
                        {it.award !== null && <span>kill +${it.award}</span>}
                      </div>
                      {wrongSide && <div className="font-mono text-[9px] text-slate-500">{it.sides.join("/")} only</div>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          Prices, kill awards, magazines and side restrictions come from CS:GO&apos;s final items_game.txt. Buying a new primary or pistol
          replaces the one in that slot, as in the game. Kevlar + Helmet costs $350 if you already have full kevlar.
        </p>
      </div>
    </div>
  );
}
