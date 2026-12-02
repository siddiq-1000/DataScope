"use client";

import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import type { Weapon } from "@/lib/types";
import { WEAPON_LABELS, WEAPON_SHORT } from "@/lib/scenario";

export function WeaponPicker({
  value,
  onChange,
  weapons,
  side,
}: {
  value: Record<string, number>;
  onChange: (next: Record<string, number>) => void;
  weapons: Weapon[];
  side: "CT" | "T";
}) {
  const [pick, setPick] = useState("");

  const grouped = useMemo(() => {
    const groups: Record<string, Weapon[]> = {};
    for (const w of weapons) {
      (groups[w.type] ||= []).push(w);
    }
    return groups;
  }, [weapons]);

  const add = () => {
    if (!pick) return;
    const current = value[pick] ?? 0;
    if (current >= 5) return;
    onChange({ ...value, [pick]: current + 1 });
    setPick("");
  };

  const bump = (id: string, delta: number) => {
    const next = { ...value };
    const count = (next[id] ?? 0) + delta;
    if (count <= 0) delete next[id];
    else next[id] = Math.min(5, count);
    onChange(next);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">Weapons</span>
        <span className="font-mono text-[9px] text-slate-600">{Object.values(value).reduce((a, b) => a + b, 0)} carried</span>
      </div>

      <div className="flex gap-1.5">
        <select value={pick} onChange={(e) => setPick(e.target.value)} className="select py-1.5 text-xs">
          <option value="">Add weapon…</option>
          {Object.entries(grouped).map(([type, list]) => (
            <optgroup key={type} label={type}>
              {list.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} · ${w.price}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button type="button" onClick={add} disabled={!pick} className="btn-ghost px-2.5 py-1.5">
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {Object.entries(value).length === 0 && (
          <span className="py-1 font-mono text-[10px] text-slate-600">No weapons — eco / pistol only</span>
        )}
        {Object.entries(value).map(([id, count]) => (
          <span
            key={id}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-1 font-mono text-[10px] ${
              side === "CT" ? "border-neon-blue/30 bg-neon-blue/10 text-neon-blue" : "border-neon-amber/30 bg-neon-amber/10 text-neon-amber"
            }`}
            title={WEAPON_LABELS[id] ?? id}
          >
            <span className="font-semibold">{WEAPON_SHORT[id] ?? id.toUpperCase()}</span>
            <button type="button" onClick={() => bump(id, -1)} className="px-0.5 text-slate-400 hover:text-white">
              −
            </button>
            <span className="w-3 text-center text-slate-100">{count}</span>
            <button type="button" onClick={() => bump(id, 1)} className="px-0.5 text-slate-400 hover:text-white">
              +
            </button>
            <button type="button" onClick={() => onChange(Object.fromEntries(Object.entries(value).filter(([k]) => k !== id)))} className="ml-0.5 text-slate-500 hover:text-neon-red">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
