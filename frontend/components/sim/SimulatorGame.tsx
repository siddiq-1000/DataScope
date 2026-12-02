"use client";
import clsx from "clsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ExternalLink, ScanSearch, Eye, Keyboard, Maximize2, Play, Settings2, ShoppingCart, Trash2, Users, Video } from "lucide-react";
import type { LoadoutFile, Material } from "@/lib/types";
import { HU_PER_M } from "@/lib/ballistics";
import type { EngineSettings, SimEngine, Snapshot, SpawnKey, SpecMode, ViewMode } from "@/lib/sim/engine";
import { DEFAULT_SETTINGS } from "@/lib/sim/engine";
import { BuyMenu } from "./BuyMenu";
import { labelOf } from "./MechanicsPanel";
import { WeaponPicker } from "./WeaponPicker";

const m = (u: number) => (u / HU_PER_M).toFixed(1);

const SPAWNS: { key: SpawnKey; label: string }[] = [
  { key: "T", label: "T spawn" },
  { key: "CT", label: "CT spawn" },
  { key: "RANGE", label: "Range lane" },
  { key: "WALLBANG", label: "Wallbang range" },
  { key: "JUMP", label: "Jump course" },
];

const CONTROLS: [string, string][] = [
  ["Click", "Play (locks the mouse when the browser allows it)"],
  ["Arrows", "Turn / look (always works)"],
  ["W A S D", "Move (Source acceleration)"],
  ["Space", "Jump (~57 u)"],
  ["C / Ctrl", "Crouch (crouch-jump ~66 u)"],
  ["Shift", "Walk (52 % speed, silent)"],
  ["Mouse 1", "Fire / slash / throw (full)"],
  ["Mouse 2", "Scope · silencer · burst · stab · underhand throw (aim scope on other guns)"],
  ["Z", "Scope to aim: real scope, or aim scope 2× → 4× → 6× → off"],
  ["R", "Reload"],
  ["1-5", "Primary · pistol · knife/Zeus · grenades · C4"],
  ["Q", "Last weapon"],
  ["G", "Drop weapon"],
  ["B", "Buy menu"],
  ["V", "Cycle first / third / spectate"],
  ["Tab", "Next spectate target"],
  ["Wheel", "Spectate zoom"],
  ["H", "Show hitboxes"],
  ["X", "Clear tracers, decals & grenades"],
  ["Esc", "Pause and get the mouse back"],
];

function Crosshair({ snap }: { snap: Snapshot }) {
  if (snap.viewMode === "spectate" || snap.scopeOverlay === "sniper" || snap.scopeOverlay === "aim") return null;
  const gap = Math.max(3, Math.min(80, snap.spreadPx));
  const len = 8;
  const style = "absolute bg-neon-green shadow-[0_0_2px_#000]";
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0">
      <div className={style} style={{ width: 2, height: len, left: -1, top: -gap - len }} />
      <div className={style} style={{ width: 2, height: len, left: -1, top: gap }} />
      <div className={style} style={{ width: len, height: 2, top: -1, left: -gap - len }} />
      <div className={style} style={{ width: len, height: 2, top: -1, left: gap }} />
      {snap.recoilDot && (Math.abs(snap.recoilDot.x) > 1.5 || Math.abs(snap.recoilDot.y) > 1.5) && (
        <div
          className="absolute h-1.5 w-1.5 rounded-full bg-neon-red shadow-[0_0_6px_#fb7185]"
          style={{ left: snap.recoilDot.x - 3, top: snap.recoilDot.y - 3 }}
          title="Where the next bullet goes (recoil)"
        />
      )}
    </div>
  );
}

function ScopeOverlay({ kind, mag = 0 }: { kind: Snapshot["scopeOverlay"]; mag?: number }) {
  if (kind === "none") return null;
  if (kind === "aim")
    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="relative h-[64vmin] w-[64vmin] rounded-full border-[6px] border-black/90 shadow-[0_0_0_200vmax_rgba(0,0,0,0.72),inset_0_0_40px_rgba(0,0,0,0.6)]">
          <div className="absolute left-0 right-0 top-1/2 h-px bg-black/80" />
          <div className="absolute bottom-0 top-0 left-1/2 w-px bg-black/80" />
          {[-3, -2, -1, 1, 2, 3].map((i) => (
            <div key={`h${i}`} className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-black/80" style={{ left: `${50 + i * 6}%` }} />
          ))}
          {[1, 2, 3].map((i) => (
            <div key={`v${i}`} className="absolute left-1/2 h-px w-2 -translate-x-1/2 bg-black/80" style={{ top: `${50 + i * 6}%` }} />
          ))}
          <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500 shadow-[0_0_6px_#ef4444]" />
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/70 px-2 py-0.5 font-mono text-[11px] text-neon-cyan">
            {mag}× aim scope · Z / Mouse 2 to change
          </div>
        </div>
      </div>
    );
  if (kind === "dot")
    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="h-[60vmin] w-[60vmin] rounded-full border-[3px] border-black/80 shadow-[0_0_0_200vmax_rgba(0,0,0,0.55)]" />
        <div className="absolute h-1.5 w-1.5 rounded-full bg-red-500" />
      </div>
    );
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="h-[86vmin] w-[86vmin] rounded-full shadow-[0_0_0_200vmax_#000]" />
      <div className="absolute left-0 right-0 top-1/2 h-px bg-black" />
      <div className="absolute bottom-0 top-0 left-1/2 w-px bg-black" />
    </div>
  );
}

function AimPanel({ snap }: { snap: Snapshot }) {
  const a = snap.aim;
  if (!a) return null;
  return (
    <div className="pointer-events-none w-64 rounded-lg border border-white/10 bg-black/55 p-2.5 text-[11px] text-slate-200 backdrop-blur-sm">
      <div className="mb-1 font-mono text-[9px] uppercase tracking-[0.2em] text-neon-cyan">Aim intel</div>
      <div className="flex justify-between">
        <span className="text-slate-400">Distance</span>
        <span className="font-mono">{a.distanceU === null ? "sky" : `${Math.round(a.distanceU)} u · ${m(a.distanceU)} m`}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-slate-400">Zone</span>
        <span>{a.zone}</span>
      </div>
      {a.kind === "bot" && (
        <div className="flex justify-between">
          <span className="text-slate-400">Target</span>
          <span>
            {a.botName} · <b className="text-neon-amber">{a.hitgroup}</b> · {a.botHp} HP
          </span>
        </div>
      )}
      {a.kind === "surface" && (
        <>
          <div className="flex justify-between">
            <span className="text-slate-400">Surface</span>
            <span className="truncate pl-2">{a.surfaceLabel}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Thickness</span>
            <span className="font-mono">
              {a.thicknessU?.toFixed(0)} u · {((a.thicknessU ?? 0) * 2.54).toFixed(0)} cm
            </span>
          </div>
          {a.penetrable !== undefined && (
            <div className="flex justify-between">
              <span className="text-slate-400">Wallbang</span>
              <span className={a.penetrable ? "text-neon-green" : "text-neon-red"}>
                {a.penetrable ? `passes · ${a.throughPct}% dmg left` : "blocked"}
              </span>
            </div>
          )}
          {a.jump && (
            <div className="mt-1 rounded bg-neon-cyan/10 px-1.5 py-1 text-neon-cyan">
              Box {a.jump.height} u: {a.jump.verdict}
            </div>
          )}
        </>
      )}
      {!a.inRange && a.distanceU !== null && <div className="text-neon-red">Out of weapon range</div>}
      {a.predicted.length > 0 && (
        <table className="mt-1.5 w-full font-mono text-[10px]">
          <thead className="text-slate-500">
            <tr>
              <th className="text-left font-normal">hit</th>
              <th className="text-right font-normal">dmg</th>
              <th className="text-right font-normal">to kill</th>
            </tr>
          </thead>
          <tbody>
            {a.predicted.map((p) => (
              <tr key={p.hitgroup} className={p.hitgroup === a.hitgroup ? "text-neon-amber" : ""}>
                <td>{p.hitgroup}</td>
                <td className="text-right">{p.damage}</td>
                <td className="text-right">{Number.isFinite(p.stk) ? p.stk : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function SprayPlot({ snap, big = false }: { snap: Snapshot; big?: boolean }) {
  const size = big ? 260 : 120;
  const pts = snap.spray;
  const maxDeg = Math.max(3, ...pts.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)))) * 1.1;
  const s = (v: number) => (v / maxDeg) * (size / 2);
  return (
    <svg width={size} height={size} className="rounded-md border border-white/10 bg-black/50">
      <line x1={size / 2} y1={0} x2={size / 2} y2={size} stroke="#334155" />
      <line x1={0} y1={size / 2} x2={size} y2={size / 2} stroke="#334155" />
      <polyline
        fill="none"
        stroke="#64748b"
        strokeWidth={1}
        points={pts.map((p) => `${size / 2 + s(p.x)},${size / 2 - s(p.y)}`).join(" ")}
      />
      {pts.map((p, i) => (
        <circle
          key={i}
          cx={size / 2 + s(p.x)}
          cy={size / 2 - s(p.y)}
          r={big ? 3.5 : 2.5}
          fill={p.head ? "#fb7185" : p.hit ? "#fbbf24" : i === 0 ? "#34d399" : "#e2e8f0"}
        />
      ))}
      <text x={4} y={12} fill="#94a3b8" fontSize={10} fontFamily="monospace">
        ±{maxDeg.toFixed(1)}° · {pts.length} shots
      </text>
    </svg>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 hover:bg-white/5">
      <span className="text-[12px] text-slate-300">{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-cyan-400" />
    </label>
  );
}

function SettingsPanel({ settings, set }: { settings: EngineSettings; set: (p: Partial<EngineSettings>) => void }) {
  return (
    <div className="space-y-1">
      <label className="block px-2 text-[12px] text-slate-300">
        Sensitivity {settings.sensitivity.toFixed(2)} (CS:GO scale, m_yaw 0.022)
        <input type="range" min={0.3} max={6} step={0.05} value={settings.sensitivity} onChange={(e) => set({ sensitivity: Number(e.target.value) })} className="w-full accent-cyan-400" />
      </label>
      <label className="block px-2 text-[12px] text-slate-300">
        FOV {settings.fov}° (4:3 horizontal, CS:GO default 90)
        <input type="range" min={70} max={110} step={1} value={settings.fov} onChange={(e) => set({ fov: Number(e.target.value) })} className="w-full accent-cyan-400" />
      </label>
      <div className="px-2 pt-1 text-[12px] text-slate-300">Tracers</div>
      <div className="flex gap-1 px-2">
        {(["all", "game", "off"] as const).map((t) => (
          <button
            key={t}
            onClick={() => set({ tracerMode: t })}
            className={clsx("flex-1 rounded-md border px-2 py-1 text-[11px]", settings.tracerMode === t ? "border-neon-cyan bg-neon-cyan/15 text-white" : "border-ink-600 text-slate-400")}
          >
            {t === "all" ? "Every shot" : t === "game" ? "In-game rate" : "Off"}
          </button>
        ))}
      </div>
      <div className="px-2 pt-1 text-[12px] text-slate-300">Bot armor</div>
      <div className="flex gap-1 px-2">
        {(["none", "kevlar", "helmet"] as const).map((t) => (
          <button
            key={t}
            onClick={() => set({ botArmor: t })}
            className={clsx("flex-1 rounded-md border px-2 py-1 text-[11px]", settings.botArmor === t ? "border-neon-cyan bg-neon-cyan/15 text-white" : "border-ink-600 text-slate-400")}
          >
            {t === "none" ? "None" : t === "kevlar" ? "Kevlar" : "Kevlar + helmet"}
          </button>
        ))}
      </div>
      <Toggle label="Keep tracers (spray analysis)" value={settings.tracerPersist} onChange={(v) => set({ tracerPersist: v })} />
      <Toggle label="Mouse 2 = aim scope on guns without one" value={settings.aimScopeRightClick} onChange={(v) => set({ aimScopeRightClick: v })} />
      <Toggle label="Recoil dot (where bullets go)" value={settings.recoilCrosshair} onChange={(v) => set({ recoilCrosshair: v })} />
      <Toggle label="Bots move (strafe / peek)" value={settings.botsMove} onChange={(v) => set({ botsMove: v })} />
      <Toggle label="Show hitboxes (H)" value={settings.showHitboxes} onChange={(v) => set({ showHitboxes: v })} />
      <Toggle label="Grenade trajectory preview" value={settings.grenadePreview} onChange={(v) => set({ grenadePreview: v })} />
      <Toggle label="Infinite ammo" value={settings.infiniteAmmo} onChange={(v) => set({ infiniteAmmo: v })} />
      <Toggle label="Unlimited money" value={settings.unlimitedMoney} onChange={(v) => set({ unlimitedMoney: v })} />
    </div>
  );
}

export function SimulatorGame({ loadout, materials }: { loadout: LoadoutFile; materials: Material[] }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SimEngine | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [buyOpen, setBuyOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<EngineSettings>(DEFAULT_SETTINGS);
  const [, setTick] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => {
    try {
      setEmbedded(window.self !== window.top);
    } catch {
      setEmbedded(true);
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    let engine: SimEngine | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    import("@/lib/sim/engine")
      .then(({ SimEngine }) => {
        if (disposed || !hostRef.current) return;
        try {
          engine = new SimEngine(hostRef.current, loadout, materials);
        } catch (e) {
          setError(e instanceof Error ? e.message : "WebGL could not start");
          return;
        }
        engineRef.current = engine;
        (window as unknown as { __datascopeSim?: SimEngine }).__datascopeSim = engine;
        engine.onRequestBuy = () => setBuyOpen(true);
        timer = setInterval(() => engine && setSnap(engine.snapshot()), 50);
      })
      .catch((e) => setError(String(e)));
    return () => {
      disposed = true;
      if (timer) clearInterval(timer);
      engine?.dispose();
      engineRef.current = null;
    };
  }, [loadout, materials]);

  const set = useCallback((patch: Partial<EngineSettings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    engineRef.current?.updateSettings(patch);
  }, []);

  // Keep the React copy in sync when the engine toggles settings via hotkeys (H).
  useEffect(() => {
    const e = engineRef.current;
    if (e && e.settings.showHitboxes !== settings.showHitboxes) setSettings({ ...e.settings });
  }, [snap, settings.showHitboxes]);

  const engine = engineRef.current;
  const play = () => {
    setBuyOpen(false);
    setShowSettings(false);
    setPickerOpen(false);
    engine?.play();
  };
  const pauseThen = (fn: () => void) => {
    engine?.pause();
    fn();
  };
  const view = (v: ViewMode) => engine?.setViewMode(v);
  const spec = (s: SpecMode) => engine?.setSpecMode(s);
  const fullscreen = () => {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.().then(() => engine?.play()).catch(() => undefined);
  };

  const btn = (active: boolean) =>
    clsx(
      "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition",
      active ? "border-neon-cyan bg-neon-cyan/20 text-white" : "border-white/15 bg-black/50 text-slate-200 hover:border-neon-cyan/70 hover:text-white",
    );

  return (
    <div className="space-y-4">
      <div
        ref={wrapRef}
        className="relative h-[min(74vh,780px)] min-h-[480px] w-full select-none overflow-hidden rounded-xl border border-ink-600 bg-black"
      >
        <div ref={hostRef} className="absolute inset-0" />
        {error && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-neon-red">
            The 3D simulator needs WebGL: {error}
          </div>
        )}
        {snap && (
          <>
            <ScopeOverlay kind={snap.scopeOverlay} mag={snap.aimZoom} />
            <Crosshair snap={snap} />
            {snap.flash > 0 && <div className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: snap.flash }} />}

            {/* top toolbar */}
            <div className="absolute left-2 right-2 top-2 z-30 flex flex-wrap items-start gap-1.5">
              <button className={btn(snap.viewMode === "first")} onClick={() => view("first")}>
                <Eye className="h-3.5 w-3.5" /> First person
              </button>
              <button className={btn(snap.viewMode === "third")} onClick={() => view("third")}>
                <Camera className="h-3.5 w-3.5" /> Third person
              </button>
              <button className={btn(snap.viewMode === "spectate")} onClick={() => view("spectate")}>
                <Video className="h-3.5 w-3.5" /> Spectate
              </button>
              {snap.viewMode === "spectate" && (
                <>
                  {(["free", "follow", "overhead"] as SpecMode[]).map((s) => (
                    <button key={s} className={btn(snap.specMode === s)} onClick={() => spec(s)}>
                      {s === "free" ? "Free-fly" : s === "follow" ? "Follow" : "Overhead"}
                    </button>
                  ))}
                  <button className={btn(false)} onClick={() => engine?.cycleSpecTarget(1)}>
                    <Users className="h-3.5 w-3.5" /> {snap.specTarget} (Tab)
                  </button>
                </>
              )}
              <WeaponPicker
                data={loadout}
                currentId={snap.weaponId}
                open={pickerOpen}
                setOpen={(v) => (v && engine?.pause(), setPickerOpen(v))}
                onPick={(id) => engine?.equip(id)}
              />
              <button
                className={btn(snap.zoom > 0 || snap.aimZoom > 0)}
                onClick={() => engine?.toggleScope()}
                title="Scope to aim (Z). Real scope on AWP/SSG/AUG/SG 553/autos; aim scope 2×/4×/6× on every other gun (view only, accuracy unchanged)."
              >
                <ScanSearch className="h-3.5 w-3.5" /> Scope (Z){snap.aimZoom > 0 ? ` · ${snap.aimZoom}×` : snap.zoom > 0 ? ` · zoom ${snap.zoom}` : ""}
              </button>
              <div className="ml-auto flex flex-wrap gap-1.5">
                <button className={btn(buyOpen)} onClick={() => pauseThen(() => setBuyOpen(true))}>
                  <ShoppingCart className="h-3.5 w-3.5" /> Buy (B)
                </button>
                <button className={btn(showSettings)} onClick={() => pauseThen(() => setShowSettings((v) => !v))}>
                  <Settings2 className="h-3.5 w-3.5" /> Settings
                </button>
                <button className={btn(false)} onClick={() => engine?.clearMarks()}>
                  <Trash2 className="h-3.5 w-3.5" /> Clear
                </button>
                <button className={btn(false)} onClick={fullscreen}>
                  <Maximize2 className="h-3.5 w-3.5" /> Fullscreen
                </button>
              </div>
            </div>

            {/* left: aim intel + movement */}
            <div className="pointer-events-none absolute left-2 top-14 space-y-2">
              <AimPanel snap={snap} />
              <div className="w-64 rounded-lg border border-white/10 bg-black/55 p-2.5 font-mono text-[10px] text-slate-300 backdrop-blur-sm">
                <div className="mb-1 text-[9px] uppercase tracking-[0.2em] text-neon-green">Movement</div>
                <div className="flex justify-between">
                  <span>speed</span>
                  <span>
                    {snap.speed} / {snap.maxSpeed} u/s
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>stance</span>
                  <span>{!snap.onGround ? "airborne" : snap.ducked ? "crouched" : snap.walking ? "walking" : "standing"}</span>
                </div>
                <div className="flex justify-between">
                  <span>last jump</span>
                  <span>{snap.lastJumpHeight} u</span>
                </div>
                <div className="flex justify-between">
                  <span>inaccuracy</span>
                  <span>{snap.inaccuracyDeg.toFixed(2)}°</span>
                </div>
                <div className="flex justify-between">
                  <span>position</span>
                  <span>
                    {snap.pos[0]}, {snap.pos[1]}, {snap.pos[2]}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>zone</span>
                  <span>{snap.zone}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>fps</span>
                  <span>{snap.fps}</span>
                </div>
              </div>
            </div>

            {/* right: kill feed + spray */}
            <div className="pointer-events-none absolute right-2 top-14 flex w-72 flex-col items-end gap-1.5">
              {snap.feed.slice(0, 5).map((f) => (
                <div
                  key={f.id}
                  className={clsx(
                    "max-w-full rounded-md border bg-black/60 px-2 py-1 text-[11px]",
                    f.tone === "kill" ? "border-neon-red/60 text-white" : f.tone === "warn" ? "border-neon-amber/50 text-neon-amber" : "border-white/10 text-slate-300",
                  )}
                >
                  {f.text}
                </div>
              ))}
              {snap.spray.length > 0 && (
                <div className="mt-1 text-right">
                  <div className="mb-0.5 font-mono text-[9px] uppercase tracking-[0.2em] text-slate-400">Spray pattern (last burst)</div>
                  <SprayPlot snap={snap} />
                </div>
              )}
            </div>

            {/* bottom HUD */}
            <div className="pointer-events-none absolute bottom-2 left-2 flex items-end gap-2">
              <div className="rounded-lg border border-white/10 bg-black/60 px-3 py-2">
                <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-slate-400">Health</div>
                <div className="text-2xl font-semibold text-white">100</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/60 px-3 py-2">
                <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-slate-400">Armor</div>
                <div className="text-2xl font-semibold text-white">
                  {snap.armor}
                  <span className="ml-1 text-xs text-slate-400">{snap.helmet ? "+helmet" : ""}</span>
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/60 px-3 py-2">
                <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-slate-400">Money · {snap.side}</div>
                <div className="text-2xl font-semibold text-neon-green">{Number.isFinite(snap.money) ? `$${snap.money}` : "∞"}</div>
              </div>
            </div>

            <div className="pointer-events-none absolute bottom-[104px] right-2 flex flex-col items-end gap-1">
              {snap.slots.map((s) => (
                <div
                  key={s.key}
                  className={clsx(
                    "w-48 rounded-md border px-2 py-1 text-right",
                    s.active ? "border-neon-cyan bg-neon-cyan/20" : "border-white/10 bg-black/55",
                    s.ids.length === 0 && "opacity-40",
                  )}
                >
                  <div className="font-mono text-[9px] text-slate-400">
                    {s.key} · {s.label}
                  </div>
                  <div className="truncate text-[11px] text-white">{s.ids.length ? s.ids.map(labelOf).join(", ") : "empty"}</div>
                </div>
              ))}
            </div>

            <div className="pointer-events-none absolute bottom-2 right-2 rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-right">
              <div className="text-[13px] font-medium text-white">{snap.weaponId ? labelOf(snap.weaponId) : "-"}</div>
              {snap.clip !== null && (
                <div className="text-3xl font-semibold text-white">
                  {snap.clip}
                  <span className="ml-1 text-base text-slate-400">/ {snap.reserve}</span>
                </div>
              )}
              <div className="flex justify-end gap-1 font-mono text-[9px] uppercase text-slate-400">
                {snap.zoom > 0 && <span className="text-neon-cyan">zoom {snap.zoom}</span>}
                {snap.aimZoom > 0 && <span className="text-neon-cyan">aim {snap.aimZoom}×</span>}
                {snap.silencer !== null && <span>{snap.silencer ? "silenced" : "unsilenced"}</span>}
                {snap.burst !== null && <span>{snap.burst ? "burst" : "single/auto"}</span>}
                {snap.held === "grenade" && <span>{snap.grenades.length} grenade(s)</span>}
              </div>
              {snap.reloading !== null && (
                <div className="mt-1 h-1.5 w-40 overflow-hidden rounded bg-white/10">
                  <div className="h-full bg-neon-amber" style={{ width: `${snap.reloading * 100}%` }} />
                </div>
              )}
            </div>

            {(snap.plant.progress !== null || snap.plant.bombTimer !== null) && (
              <div className="pointer-events-none absolute left-1/2 top-[62%] -translate-x-1/2 rounded-md bg-black/70 px-3 py-1.5 text-center text-sm text-neon-red">
                {snap.plant.progress !== null ? `Planting… ${Math.round(snap.plant.progress * 100)}%` : `Bomb: ${snap.plant.bombTimer?.toFixed(1)} s`}
              </div>
            )}

            {showSettings && (
              <div className="absolute right-2 top-14 z-30 w-80 rounded-xl border border-ink-600 bg-ink-900/95 p-3 shadow-2xl">
                <div className="mb-2 flex items-center justify-between">
                  <span className="eyebrow">Settings</span>
                  <button className="text-xs text-slate-400 hover:text-white" onClick={() => setShowSettings(false)}>
                    close
                  </button>
                </div>
                <SettingsPanel settings={settings} set={set} />
              </div>
            )}

            {snap.locked && snap.freeMouse && (
              <div className="pointer-events-auto absolute left-1/2 top-12 z-10 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-neon-amber/50 bg-black/75 px-3 py-1.5 text-[11px] text-neon-amber">
                Mouse capture is blocked here: move the mouse to aim, push it to an edge or use the arrow keys to turn. Esc pauses.
                {embedded && (
                  <a href={typeof window !== "undefined" ? window.location.href : "#"} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded border border-neon-amber/60 px-1.5 py-0.5 text-white hover:bg-neon-amber/20">
                    <ExternalLink className="h-3 w-3" /> New tab
                  </a>
                )}
              </div>
            )}

            {!snap.locked && !buyOpen && !showSettings && !pickerOpen && (
              <div className="absolute inset-x-0 bottom-0 top-12 z-20 flex items-center justify-center bg-black/35 p-4">
                <div className="max-h-full w-full max-w-md overflow-y-auto rounded-xl border border-ink-600 bg-ink-900/95 p-4 shadow-2xl">
                  <div className="eyebrow">Training compound · CS:GO movement & weapon rules</div>
                  <button
                    onClick={play}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-neon-cyan px-6 py-3 text-base font-semibold text-ink-950 shadow-[0_0_24px_rgba(34,211,238,0.45)] hover:brightness-110"
                  >
                    <Play className="h-5 w-5" /> Play
                  </button>
                  {embedded && (
                    <a
                      href={typeof window !== "undefined" ? window.location.href : "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-400 hover:text-white"
                    >
                      <ExternalLink className="h-3 w-3" /> Open in a new tab for full mouse lock
                    </a>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <div className="field-label mb-1">Side</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(["T", "CT"] as const).map((s) => (
                          <button key={s} className={btn(snap.side === s)} onClick={() => (engine?.setSide(s), setTick((n) => n + 1))}>
                            {s === "T" ? "T" : "CT"}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="field-label mb-1">Weapon</div>
                      <button className={btn(false)} onClick={() => setPickerOpen(true)}>
                        Choose &amp; how to shoot
                      </button>
                    </div>
                  </div>
                  <div className="mt-3">
                    <div className="field-label mb-1">Teleport</div>
                    <div className="flex flex-wrap gap-1.5">
                      {SPAWNS.map((s) => (
                        <button key={s.key} className={btn(false)} onClick={() => engine?.teleport(s.key)}>
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button className="mt-3 flex items-center gap-1.5 text-[12px] text-slate-300 hover:text-white" onClick={() => setShowControls((v) => !v)}>
                    <Keyboard className="h-3.5 w-3.5" /> {showControls ? "Hide controls" : "Show controls"}
                  </button>
                  {showControls && (
                    <div className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12px]">
                      {CONTROLS.map(([k, v]) => (
                        <div key={k} className="contents">
                          <kbd className="rounded border border-ink-500 bg-ink-800 px-1.5 py-0.5 text-center font-mono text-[11px] text-white">{k}</kbd>
                          <span className="text-slate-300">{v}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
                    Original map (not a Valve asset) in Source units: 1 m = 39.37 u. Bots don&apos;t shoot back. Stats from CS:GO&apos;s final items_game.txt;
                    recoil shape, reload times and knife damage are approximations.
                  </p>
                </div>
              </div>
            )}

            {buyOpen && engine && (
              <BuyMenu
                data={loadout}
                side={snap.side}
                money={engine.loadoutFor().money}
                inv={engine.loadoutFor().inv}
                onBuy={(id) => engine.buy(id)}
                onSell={(slot) => engine.sell(slot)}
                onClose={() => setBuyOpen(false)}
              />
            )}
          </>
        )}
      </div>

      {snap && <SessionDetails snap={snap} onReset={() => engine?.resetStats()} />}
    </div>
  );
}

function SessionDetails({ snap, onReset }: { snap: Snapshot; onReset: () => void }) {
  const s = snap.stats;
  const acc = s.shots ? Math.round((s.hits / s.shots) * 100) : 0;
  const hs = s.hits ? Math.round((s.headshots / s.hits) * 100) : 0;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
      <div className="panel p-4">
        <div className="mb-2 flex items-center justify-between">
          <div>
            <div className="eyebrow">Hit log</div>
            <div className="text-sm text-slate-300">Every bullet that reached a bot: hitgroup, damage after armor, distance and walls passed</div>
          </div>
          <button className="chip hover:text-white" onClick={onReset}>
            Reset stats
          </button>
        </div>
        <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {[
            ["Shots", s.shots],
            ["Hits", s.hits],
            ["Accuracy", `${acc}%`],
            ["Headshot %", `${hs}%`],
            ["Kills", s.kills],
            ["Damage", s.damage],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-lg border border-ink-600 bg-ink-850 px-2 py-1.5">
              <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500">{k}</div>
              <div className="text-lg font-semibold text-white">{v}</div>
            </div>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">
              <tr>
                <th className="py-1 pr-3">Weapon</th>
                <th className="pr-3">Target</th>
                <th className="pr-3">Hitgroup</th>
                <th className="pr-3 text-right">HP dmg</th>
                <th className="pr-3 text-right">Armor dmg</th>
                <th className="pr-3 text-right">Distance</th>
                <th className="pr-3">Through</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {snap.hitlog.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-3 text-slate-500">
                    No hits yet. Click the game, buy a rifle with B and shoot the bots on the range lane.
                  </td>
                </tr>
              )}
              {snap.hitlog.map((h) => (
                <tr key={h.id} className="border-t border-ink-700/70">
                  <td className="py-1 pr-3 text-slate-200">{labelOf(h.weapon)}</td>
                  <td className="pr-3 text-slate-400">{h.target}</td>
                  <td className={clsx("pr-3", h.hitgroup === "head" ? "text-neon-red" : "text-slate-300")}>
                    {h.hitgroup}
                    {h.note ? ` · ${h.note}` : ""}
                  </td>
                  <td className="pr-3 text-right font-mono text-white">{h.damage}</td>
                  <td className="pr-3 text-right font-mono text-slate-400">{h.armorDamage}</td>
                  <td className="pr-3 text-right font-mono text-slate-400">
                    {h.distanceU ? `${h.distanceU} u · ${m(h.distanceU)} m` : "-"}
                  </td>
                  <td className="pr-3 text-neon-amber">{h.walls.length ? h.walls.join(" + ") : "-"}</td>
                  <td className={h.killed ? "text-neon-red" : "text-slate-400"}>{h.killed ? "KILL" : `${h.hpLeft} HP left`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="panel p-4">
        <div className="eyebrow">Spray analyzer</div>
        <div className="mb-2 max-w-[260px] text-[12px] text-slate-400">
          Where each bullet of the last spray went, relative to where you started aiming (green = first shot, amber = body hit, red =
          headshot). Pull the mouse down to compensate.
        </div>
        <SprayPlot snap={snap} big />
      </div>
    </div>
  );
}
