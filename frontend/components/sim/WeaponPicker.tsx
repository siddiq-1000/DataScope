"use client";
import clsx from "clsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Crosshair as CrosshairIcon } from "lucide-react";
import type { LoadoutFile, LoadoutWeapon } from "@/lib/types";
import { HU_PER_M, inaccuracyRad, loadoutShotsToKill } from "@/lib/ballistics";
import { recoilKick } from "@/lib/sim/weapons";
import { labelOf, WEAPON_CLASS_LABEL } from "./MechanicsPanel";

type Group = { key: string; label: string; items: LoadoutWeapon[] };

function groupOf(w: LoadoutWeapon): string {
  if (w.weapon_type === "SniperRifle") return "Snipers";
  if (w.weapon_type === "Shotgun") return "Shotguns";
  if (w.weapon_type === "Machinegun") return "Machine guns";
  if (w.weapon_type === "Taser") return "Zeus";
  return w.menu_group;
}
const ORDER = ["Pistols", "SMGs", "Rifles", "Snipers", "Shotguns", "Machine guns", "Zeus"];

const deg = (rad: number) => (rad * 180) / Math.PI;

/** Accumulated recoil (bullet direction = view + 2 × aimpunch) for a full-auto spray, no recovery between shots. */
function sprayPath(w: LoadoutWeapon, shots: number): { x: number; y: number }[] {
  let p = 0;
  let y = 0;
  const pts = [{ x: 0, y: 0 }];
  for (let n = 0; n < shots - 1; n += 1) {
    const [dp, dy] = recoilKick(w, n);
    p += dp * 2;
    y += dy * 2;
    pts.push({ x: y, y: p });
  }
  return pts;
}

export interface WeaponGuide {
  firstShotDeg: number;
  movingDeg: number;
  headRangeM: number;
  accurateSpeed: number;
  pullDownDeg: number;
  sprayShots: number;
  recoveryS: number;
  stk: { label: string; head: number; chest: number }[];
  steps: string[];
}

export function weaponGuide(w: LoadoutWeapon): WeaponGuide {
  const base = inaccuracyRad(w.inaccuracy_stand) + inaccuracyRad(w.spread);
  const moving = base + inaccuracyRad(w.inaccuracy_move);
  // Distance at which the first-shot cone radius is under ~10 cm (half a head width).
  const headRangeM = base > 0 ? 0.1 / Math.tan(base) : 999;
  const accurateSpeed = Math.round(w.max_player_speed * 0.34);
  const sprayShots = Math.min(w.clip_size ?? 1, 30);
  const path = sprayPath(w, Math.min(sprayShots, 10));
  const pullDownDeg = path[path.length - 1]?.y ?? 0;
  const recoveryS = w.recovery_time_stand ?? 0.4;
  const stk = [
    { label: "10 m", u: 10 * HU_PER_M },
    { label: "25 m", u: 25 * HU_PER_M },
    { label: "50 m", u: 50 * HU_PER_M },
  ].map(({ label, u }) => ({
    label,
    head: loadoutShotsToKill(w, "head", u, 100, true),
    chest: loadoutShotsToKill(w, "chest", u, 100, true),
  }));
  const t = w.weapon_type;
  const steps: string[] = [];
  steps.push(
    `Stop before you shoot: tap the opposite move key (counter-strafe) until you're below ${accurateSpeed} u/s. Moving at full speed widens the cone from ${deg(base).toFixed(2)}° to ${deg(moving).toFixed(2)}°.`,
  );
  if (t === "SniperRifle") {
    steps.push(
      `Scope in (Mouse 2) and wait for the scope to settle; unscoped the cone is ${deg(inaccuracyRad(w.inaccuracy_stand) + inaccuracyRad(w.spread)).toFixed(2)}°, scoped ${deg(inaccuracyRad(w.inaccuracy_stand_alt) + inaccuracyRad(w.spread_alt)).toFixed(2)}°.`,
    );
    steps.push(
      stk[1].chest === 1
        ? "One shot to the chest kills an armored player at 25 m — aim at center mass, not the head."
        : `Aim for the head: ${stk[1].head} shot(s) to kill at 25 m vs ${stk[1].chest} to the chest.`,
    );
    steps.push(`Each shot reloads the bolt (${w.cycle_time.toFixed(2)} s); re-scope after every shot.`);
  } else if (t === "Shotgun") {
    steps.push(`${w.bullets} pellets per shot spread wide — fight inside ~${Math.round(w.range_modifier > 0.7 ? 15 : 10)} m and aim at the upper chest so pellets catch the head.`);
    steps.push("Don't spray at range; each pellet loses damage quickly with distance.");
  } else if (t === "Pistol" || !w.full_auto) {
    steps.push(
      `Tap one shot at a time and wait ~${recoveryS.toFixed(2)} s for the cone to reset; first shot is accurate on a head out to ~${Math.round(headRangeM)} m.`,
    );
    steps.push(stk[0].head === 1 ? "One headshot kills an armored player at 10 m — keep your crosshair at head height." : `Headshots: ${stk[0].head} to kill at 10 m (helmet). Body: ${stk[0].chest}.`);
  } else {
    steps.push(`Keep the crosshair at head height. The first shot is accurate on a head out to ~${Math.round(headRangeM)} m.`);
    steps.push(
      `Beyond ${Math.max(15, Math.round(headRangeM))} m: tap 1–2 shots. 5–${Math.max(15, Math.round(headRangeM))} m: burst 3–5 shots, then wait ${recoveryS.toFixed(2)} s for the cone to reset. Under 5 m: spray.`,
    );
    steps.push(
      `When spraying, pull the mouse DOWN about ${pullDownDeg.toFixed(1)}° over the first 10 shots, then follow the side-to-side sway in the opposite direction (see pattern).`,
    );
  }
  return {
    firstShotDeg: deg(base),
    movingDeg: deg(moving),
    headRangeM,
    accurateSpeed,
    pullDownDeg,
    sprayShots,
    recoveryS,
    stk,
    steps,
  };
}

function PatternSvg({ w }: { w: LoadoutWeapon }) {
  const size = 150;
  const shots = Math.min(w.clip_size ?? 1, 30);
  const pts = sprayPath(w, shots);
  const max = Math.max(2, ...pts.map((p) => Math.max(Math.abs(p.x) * 2, p.y))) * 1.1;
  const sx = (x: number) => size / 2 - (x / max) * size;
  const sy = (y: number) => size - 10 - (y / max) * (size - 20);
  return (
    <svg width={size} height={size} className="shrink-0 rounded-md border border-white/10 bg-black/60">
      <line x1={size / 2} y1={0} x2={size / 2} y2={size} stroke="#1e293b" />
      <polyline fill="none" stroke="#475569" points={pts.map((p) => `${sx(p.x)},${sy(p.y)}`).join(" ")} />
      {pts.map((p, i) => (
        <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={2.2} fill={i === 0 ? "#34d399" : i < 10 ? "#fbbf24" : "#e2e8f0"} />
      ))}
      <text x={4} y={12} fill="#94a3b8" fontSize={9} fontFamily="monospace">
        {shots}-shot spray
      </text>
      <text x={4} y={size - 3} fill="#64748b" fontSize={8} fontFamily="monospace">
        pull opposite ↓
      </text>
    </svg>
  );
}

function Guide({ w }: { w: LoadoutWeapon }) {
  const g = useMemo(() => weaponGuide(w), [w]);
  return (
    <div className="w-[23rem] space-y-2 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <div className="text-base font-semibold text-white">{labelOf(w.id)}</div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            {WEAPON_CLASS_LABEL[w.weapon_type] ?? w.weapon_type} · {w.sides.join("/")} · ${w.price}
          </div>
        </div>
        <div className="text-right font-mono text-[11px] text-slate-300">
          {w.clip_size ?? "-"} / {w.reserve_ammo ?? "-"} ammo
          <div className="text-slate-500">
            {Math.round(60 / w.cycle_time)} rpm · {w.max_player_speed} u/s
          </div>
        </div>
      </div>
      <div className="flex gap-3">
        {w.weapon_type !== "SniperRifle" && w.weapon_type !== "Shotgun" && w.full_auto ? (
          <PatternSvg w={w} />
        ) : null}
        <div className="grid flex-1 grid-cols-2 content-start gap-1 font-mono text-[10px]">
          <div className="rounded bg-white/5 p-1.5">
            <div className="text-slate-500">first shot</div>
            <div className="text-white">{g.firstShotDeg.toFixed(2)}°</div>
          </div>
          <div className="rounded bg-white/5 p-1.5">
            <div className="text-slate-500">running</div>
            <div className="text-neon-red">{g.movingDeg.toFixed(2)}°</div>
          </div>
          <div className="rounded bg-white/5 p-1.5">
            <div className="text-slate-500">head-accurate</div>
            <div className="text-neon-green">≤ {Math.min(999, Math.round(g.headRangeM))} m</div>
          </div>
          <div className="rounded bg-white/5 p-1.5">
            <div className="text-slate-500">stop below</div>
            <div className="text-white">{g.accurateSpeed} u/s</div>
          </div>
          <table className="col-span-2 mt-1 w-full">
            <thead className="text-slate-500">
              <tr>
                <th className="text-left font-normal">shots to kill (helmet)</th>
                {g.stk.map((s) => (
                  <th key={s.label} className="text-right font-normal">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-slate-200">
              <tr>
                <td>head</td>
                {g.stk.map((s) => (
                  <td key={s.label} className={clsx("text-right", s.head === 1 && "text-neon-green")}>
                    {Number.isFinite(s.head) ? s.head : "-"}
                  </td>
                ))}
              </tr>
              <tr>
                <td>chest</td>
                {g.stk.map((s) => (
                  <td key={s.label} className="text-right">
                    {Number.isFinite(s.chest) ? s.chest : "-"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <div className="mb-1 font-mono text-[9px] uppercase tracking-[0.2em] text-neon-cyan">How to shoot it</div>
        <ol className="list-decimal space-y-1 pl-4 text-[12px] leading-snug text-slate-200">
          {g.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </div>
      <div className="text-[10px] text-slate-500">Click to equip for free (practice). Spray shape is the Simulator&apos;s recoil approximation.</div>
    </div>
  );
}

export function WeaponPicker({
  data,
  currentId,
  open,
  setOpen,
  onPick,
}: {
  data: LoadoutFile;
  currentId: string;
  open: boolean;
  setOpen: (v: boolean) => void;
  onPick: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const groups: Group[] = useMemo(() => {
    const guns = data.weapons.filter((w) => w.slot === "primary" || w.slot === "secondary" || w.id === "taser");
    const by = new Map<string, LoadoutWeapon[]>();
    for (const w of guns) {
      const k = groupOf(w);
      by.set(k, [...(by.get(k) ?? []), w]);
    }
    return ORDER.filter((k) => by.has(k)).map((k) => ({ key: k, label: k, items: by.get(k)!.sort((a, b) => a.price - b.price) }));
  }, [data]);
  const byId = useMemo(() => new Map(data.weapons.map((w) => [w.id, w])), [data]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open, setOpen]);

  const shown = byId.get(hover ?? currentId) ?? byId.get("ak47");
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={clsx(
          "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-semibold transition",
          open ? "border-neon-amber bg-neon-amber/20 text-white" : "border-neon-amber/60 bg-black/60 text-neon-amber hover:bg-neon-amber/15 hover:text-white",
        )}
      >
        <CrosshairIcon className="h-3.5 w-3.5" /> Weapon: {currentId ? labelOf(currentId) : "-"}
        <ChevronDown className={clsx("h-3.5 w-3.5 transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-40 mt-1.5 flex max-h-[min(70vh,560px)] overflow-hidden rounded-xl border border-ink-600 bg-ink-900 shadow-2xl">
          <div className="w-52 overflow-y-auto border-r border-ink-700 py-1">
            {groups.map((g) => (
              <div key={g.key}>
                <div className="sticky top-0 bg-ink-900 px-3 pb-0.5 pt-2 font-mono text-[9px] uppercase tracking-[0.2em] text-slate-500">{g.label}</div>
                {g.items.map((w) => (
                  <button
                    key={w.id}
                    onMouseEnter={() => setHover(w.id)}
                    onFocus={() => setHover(w.id)}
                    onClick={() => {
                      onPick(w.id);
                      setOpen(false);
                    }}
                    className={clsx(
                      "flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] transition",
                      w.id === (hover ?? currentId) ? "bg-neon-cyan/15 text-white" : "text-slate-300 hover:bg-white/5",
                      w.id === currentId && "font-semibold text-neon-cyan",
                    )}
                  >
                    <span>{labelOf(w.id)}</span>
                    <span className="font-mono text-[10px] text-slate-500">${w.price}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="overflow-y-auto">{shown && <Guide w={shown} />}</div>
        </div>
      )}
    </div>
  );
}
