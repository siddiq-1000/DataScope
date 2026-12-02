"use client";

import { useMemo, useState } from "react";
import { DoorOpen, Eye, EyeOff, Lock, Unlock } from "lucide-react";
import { Panel, Toggle, Stat, Note } from "@/components/ui";
import { SendToPredictor } from "@/components/SendToPredictor";
import type { RoundState } from "@/lib/types";

type Pt = { x: number; y: number };
interface Seg {
  id: string;
  a: Pt;
  b: Pt;
  door?: boolean;
  name?: string;
}

const WALLS: Seg[] = [
  // outer shell
  { id: "top", a: { x: 40, y: 40 }, b: { x: 760, y: 40 } },
  { id: "bottom", a: { x: 40, y: 520 }, b: { x: 760, y: 520 } },
  { id: "left", a: { x: 40, y: 40 }, b: { x: 40, y: 520 } },
  { id: "right", a: { x: 760, y: 40 }, b: { x: 760, y: 520 } },
  // divider A (vertical), with door D1
  { id: "wall-a1", a: { x: 320, y: 40 }, b: { x: 320, y: 250 } },
  { id: "wall-a2", a: { x: 320, y: 300 }, b: { x: 320, y: 330 } },
  // divider B (horizontal), with door D2
  { id: "wall-b1", a: { x: 40, y: 300 }, b: { x: 270, y: 300 } },
  { id: "wall-b2", a: { x: 310, y: 300 }, b: { x: 320, y: 300 } },
  // divider C (vertical), with door D3
  { id: "wall-c1", a: { x: 560, y: 300 }, b: { x: 560, y: 440 } },
  { id: "wall-c2", a: { x: 560, y: 480 }, b: { x: 560, y: 520 } },
];

const DOORS: Seg[] = [
  { id: "d1", name: "A connector door", a: { x: 320, y: 250 }, b: { x: 320, y: 300 }, door: true },
  { id: "d2", name: "Mid door", a: { x: 270, y: 300 }, b: { x: 310, y: 300 }, door: true },
  { id: "d3", name: "B tunnel door", a: { x: 560, y: 440 }, b: { x: 560, y: 480 }, door: true },
];

const LINES: { id: string; name: string; from: Pt; to: Pt }[] = [
  { id: "l1", name: "T spawn → A site", from: { x: 120, y: 480 }, to: { x: 400, y: 180 } },
  { id: "l2", name: "T mid → A site", from: { x: 200, y: 340 }, to: { x: 440, y: 240 } },
  { id: "l3", name: "T B → B site", from: { x: 620, y: 470 }, to: { x: 150, y: 420 } },
];

function intersect(p1: Pt, p2: Pt, p3: Pt, p4: Pt): Pt | null {
  const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
  const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
}

export default function MapsPage() {
  const [open, setOpen] = useState<Record<string, boolean>>({ d1: false, d2: true, d3: false });

  const results = useMemo(() => {
    return LINES.map((line) => {
      const blockers = [...WALLS, ...DOORS];
      let nearest: { seg: Seg; point: Pt; dist: number } | null = null;
      for (const seg of blockers) {
        if (seg.door && open[seg.id]) continue;
        const point = intersect(line.from, line.to, seg.a, seg.b);
        if (!point) continue;
        const dist = Math.hypot(point.x - line.from.x, point.y - line.from.y);
        if (!nearest || dist < nearest.dist) nearest = { seg, point, dist };
      }
      return { line, clear: !nearest, blocker: nearest?.seg ?? null, point: nearest?.point ?? null };
    });
  }, [open]);

  const openCount = Object.values(open).filter(Boolean).length;

  const scenario: RoundState = {
    map: "de_mirage",
    time_left: 28,
    ct_score: 9,
    t_score: 9,
    bomb_planted: true,
    ct: {
      players_alive: 2,
      health: 140,
      armor: 100,
      helmets: 2,
      defuse_kits: 1,
      money: 2100,
      weapons: { m4a1s: 1, awp: 1 },
      grenades: { flashbang: 1, smokegrenade: 1 },
    },
    t: {
      players_alive: 2,
      health: 180,
      armor: 120,
      helmets: 2,
      defuse_kits: 0,
      money: 2600,
      weapons: { ak47: 2 },
      grenades: { hegrenade: 1 },
    },
  };

  // Baseline for the model link: the identical 2v2 state one moment before the plant, so the
  // delta isolates what planting at A does to the T win probability.
  const baseline: RoundState = JSON.parse(JSON.stringify(scenario));
  baseline.bomb_planted = false;

  return (
    <div className="space-y-5">
      <header>
        <div className="eyebrow">Lab 05 · Sightlines</div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Map &amp; Doors</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          An original top-down compound built from simple shapes. Toggle the doors and the three marked sightlines
          recompute against every wall segment in real time.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Panel
          title="Compound"
          eyebrow="Original layout · no Valve assets"
          className="xl:col-span-8"
          actions={
            <div className="flex gap-1.5">
              <button className="btn-ghost px-2 py-1" onClick={() => setOpen({ d1: true, d2: true, d3: true })}>
                <Unlock className="h-3 w-3" /> Open all
              </button>
              <button className="btn-ghost px-2 py-1" onClick={() => setOpen({ d1: false, d2: false, d3: false })}>
                <Lock className="h-3 w-3" /> Close all
              </button>
            </div>
          }
          bodyClassName="p-3"
        >
          <svg viewBox="0 0 800 560" className="w-full rounded-lg border border-ink-600/60 bg-[#060a13]">
            <defs>
              <pattern id="mapGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(56,189,248,0.06)" strokeWidth="1" />
              </pattern>
              <filter id="softGlow">
                <feGaussianBlur stdDeviation="3" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <rect x="0" y="0" width="800" height="560" fill="url(#mapGrid)" />

            {/* sites */}
            <rect x="350" y="160" width="170" height="140" rx="8" fill="rgba(56,189,248,0.06)" stroke="rgba(56,189,248,0.25)" strokeDasharray="5 5" />
            <text x="435" y="238" textAnchor="middle" className="font-mono" fill="rgba(56,189,248,0.7)" fontSize="28" letterSpacing="4">A</text>
            <rect x="70" y="330" width="170" height="120" rx="8" fill="rgba(251,191,36,0.05)" stroke="rgba(251,191,36,0.25)" strokeDasharray="5 5" />
            <text x="155" y="400" textAnchor="middle" className="font-mono" fill="rgba(251,191,36,0.7)" fontSize="28" letterSpacing="4">B</text>

            {/* spawns */}
            <g>
              <circle cx="120" cy="480" r="14" fill="rgba(251,191,36,0.18)" stroke="#fbbf24" strokeWidth="1.5" />
              <text x="120" y="511" textAnchor="middle" fill="#fbbf24" fontSize="9" className="font-mono">T SPAWN</text>
            </g>
            <g>
              <circle cx="700" cy="90" r="14" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="1.5" />
              <text x="700" y="121" textAnchor="middle" fill="#38bdf8" fontSize="9" className="font-mono">CT SPAWN</text>
            </g>

            {/* walls */}
            {WALLS.map((w) => (
              <line key={w.id} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="#2a3a5f" strokeWidth="10" strokeLinecap="square" />
            ))}
            {WALLS.map((w) => (
              <line key={`${w.id}-hl`} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="#3b527d" strokeWidth="2" strokeLinecap="square" />
            ))}

            {/* sightlines */}
            {results.map((r) => (
              <g key={r.line.id}>
                <line
                  x1={r.line.from.x}
                  y1={r.line.from.y}
                  x2={r.line.to.x}
                  y2={r.line.to.y}
                  stroke={r.clear ? "#34d399" : "#fb7185"}
                  strokeWidth="1.6"
                  strokeDasharray="6 5"
                  opacity="0.85"
                />
                {r.point && <circle cx={r.point.x} cy={r.point.y} r="5" fill="#fb7185" filter="url(#softGlow)" />}
                <circle cx={r.line.from.x} cy={r.line.from.y} r="4" fill="#fbbf24" />
                <circle cx={r.line.to.x} cy={r.line.to.y} r="4" fill={r.clear ? "#34d399" : "#fb7185"} />
              </g>
            ))}

            {/* doors */}
            {DOORS.map((d) => {
              const isOpen = open[d.id];
              const mx = (d.a.x + d.b.x) / 2;
              const my = (d.a.y + d.b.y) / 2;
              const vertical = d.a.x === d.b.x;
              return (
                <g key={d.id} className="cursor-pointer" onClick={() => setOpen({ ...open, [d.id]: !isOpen })}>
                  <line
                    x1={d.a.x}
                    y1={d.a.y}
                    x2={d.b.x}
                    y2={d.b.y}
                    stroke={isOpen ? "rgba(52,211,153,0.35)" : "#a78bfa"}
                    strokeWidth={isOpen ? 3 : 7}
                    strokeDasharray={isOpen ? "3 4" : undefined}
                    strokeLinecap="round"
                  />
                  <circle cx={mx} cy={my} r="11" fill={isOpen ? "rgba(52,211,153,0.18)" : "rgba(167,139,250,0.22)"} stroke={isOpen ? "#34d399" : "#a78bfa"} />
                  <line x1={mx} y1={my} x2={mx + (vertical ? 7 : 0)} y2={my + (vertical ? 0 : -7)} stroke={isOpen ? "#34d399" : "#a78bfa"} strokeWidth="1.5" />
                  <text
                    x={mx + (vertical ? 16 : 0)}
                    y={my + (vertical ? -14 : 18)}
                    textAnchor={vertical ? "start" : "middle"}
                    fill={isOpen ? "#34d399" : "#a78bfa"}
                    fontSize="9"
                    className="font-mono"
                  >
                    {d.id.toUpperCase()} {isOpen ? "OPEN" : "SHUT"}
                  </text>
                </g>
              );
            })}

            <text x="755" y="552" textAnchor="end" fill="rgba(148,163,184,0.4)" fontSize="9" className="font-mono">
              ORIGINAL LAYOUT · SIMPLE SHAPES ONLY
            </text>
          </svg>
          <div className="mt-2 flex flex-wrap items-center gap-4 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-neon-green" /> clear LOS</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-neon-red" /> blocked</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-neon-purple" /> door</span>
            <span className="ml-auto">{openCount}/3 doors open</span>
          </div>
        </Panel>

        <div className="space-y-4 xl:col-span-4">
          <Panel title="Sightlines" eyebrow="Raycast against walls">
            <div className="space-y-2">
              {results.map((r) => (
                <div key={r.line.id} className={`rounded-lg border px-3 py-2 ${r.clear ? "border-neon-green/30 bg-neon-green/[0.05]" : "border-neon-red/30 bg-neon-red/[0.05]"}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-200">{r.line.name}</span>
                    {r.clear ? <Eye className="h-3.5 w-3.5 text-neon-green" /> : <EyeOff className="h-3.5 w-3.5 text-neon-red" />}
                  </div>
                  <div className={`font-mono text-[10px] ${r.clear ? "text-neon-green/80" : "text-neon-red/80"}`}>
                    {r.clear ? "Line of sight open" : `Blocked by ${r.blocker?.name ?? (r.blocker?.door ? "door" : "wall")}`}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Stat label="Open lines" value={results.filter((r) => r.clear).length} unit="/ 3" accent="green" />
              <Stat label="Doors open" value={openCount} unit="/ 3" accent="purple" />
            </div>
          </Panel>

          <Panel title="Door controls" eyebrow="Toggle to change LOS">
            <div className="space-y-2">
              {DOORS.map((d) => (
                <Toggle
                  key={d.id}
                  checked={Boolean(open[d.id])}
                  onChange={(v) => setOpen({ ...open, [d.id]: v })}
                  label={`${d.id.toUpperCase()} · ${d.name}`}
                  hint={open[d.id] ? "Open — sightline may pass" : "Closed — blocks bullets and vision"}
                />
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.1em] text-slate-600">
              <DoorOpen className="h-3.5 w-3.5" /> Click a door on the map or use these switches
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SendToPredictor
          state={scenario}
          baseline={baseline}
          source="Map & Doors"
          summary="Bomb planted at A on the compound, 28 s left, 2 CT retaking against 2 T. Baseline: the same round before the plant. Predictor map is set to Mirage as a stand-in."
        />
        <Panel title="What this lab shows" eyebrow="Design notes">
          <ul className="space-y-2 text-[11px] leading-relaxed text-slate-500">
            <li>· Every wall is a line segment; a sightline is clear only when it intersects no wall and no closed door.</li>
            <li>· Opening a door removes its blocking segment, so the dashed ray can pass through the gap.</li>
            <li>· This is a teaching model, not a replica: geometry is original and does not match any Valve map.</li>
          </ul>
          <div className="mt-3">
            <Note>Blocked lines stop at the first intersection (nearest hit). Closed doors are treated as solid for both vision and bullets.</Note>
          </div>
        </Panel>
      </div>
    </div>
  );
}
