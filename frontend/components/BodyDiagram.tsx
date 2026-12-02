"use client";

import clsx from "clsx";
import type { Hitgroup } from "@/lib/types";
import { HITGROUPS } from "@/lib/ballistics";

const LABELS: Record<Hitgroup, { x: number; y: number }> = {
  head: { x: 120, y: 52 },
  chest: { x: 120, y: 128 },
  stomach: { x: 120, y: 194 },
  arm: { x: 36, y: 150 },
  leg: { x: 120, y: 300 },
};

export function BodyDiagram({
  selected,
  onSelect,
  disabled = [],
}: {
  selected: Hitgroup;
  onSelect: (h: Hitgroup) => void;
  disabled?: Hitgroup[];
}) {
  const fill = (h: Hitgroup) =>
    selected === h
      ? "rgba(167,139,250,0.55)"
      : disabled.includes(h)
        ? "rgba(148,163,184,0.05)"
        : "rgba(56,189,248,0.10)";

  const stroke = (h: Hitgroup) => (selected === h ? "#c4b5fd" : "rgba(56,189,248,0.35)");

  return (
    <svg viewBox="0 0 240 400" className="mx-auto h-[380px] w-full max-w-[260px]">
      <defs>
        <filter id="bodyGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* silhouette outline */}
      <path
        d="M120 30 C138 30 148 42 148 58 C148 76 138 88 120 88 C102 88 92 76 92 58 C92 42 102 30 120 30 Z
           M96 88 L74 96 L54 122 L44 208 L58 214 L72 156 L76 176 L80 232 L86 268 L84 372 L104 372 L112 268 L116 232 L120 214
           L124 232 L128 268 L136 372 L156 372 L154 268 L160 232 L164 176 L168 156 L182 214 L196 208 L186 122 L166 96 L144 88 Z"
        fill="rgba(15,23,42,0.6)"
        stroke="rgba(56,189,248,0.18)"
        strokeWidth="1.2"
      />
      <rect x={112} y={78} width={16} height={16} fill="rgba(15,23,42,0.9)" stroke="rgba(56,189,248,0.18)" strokeWidth="1" />

      <g className="cursor-pointer" onClick={() => onSelect("head")}>
        <circle cx={120} cy={59} r={25} fill={fill("head")} stroke={stroke("head")} strokeWidth={1.4} filter={selected === "head" ? "url(#bodyGlow)" : undefined} />
      </g>

      <g className="cursor-pointer" onClick={() => onSelect("chest")}>
        <rect x={82} y={92} width={76} height={78} rx={8} fill={fill("chest")} stroke={stroke("chest")} strokeWidth={1.4} />
      </g>

      <g className="cursor-pointer" onClick={() => onSelect("stomach")}>
        <rect x={87} y={172} width={66} height={48} rx={6} fill={fill("stomach")} stroke={stroke("stomach")} strokeWidth={1.4} />
      </g>

      <g className="cursor-pointer" onClick={() => onSelect("arm")}>
        <rect x={54} y={98} width={26} height={108} rx={12} fill={fill("arm")} stroke={stroke("arm")} strokeWidth={1.4} />
        <rect x={160} y={98} width={26} height={108} rx={12} fill={fill("arm")} stroke={stroke("arm")} strokeWidth={1.4} />
      </g>

      <g className="cursor-pointer" onClick={() => onSelect("leg")}>
        <rect x={86} y={222} width={28} height={146} rx={8} fill={fill("leg")} stroke={stroke("leg")} strokeWidth={1.4} />
        <rect x={126} y={222} width={28} height={146} rx={8} fill={fill("leg")} stroke={stroke("leg")} strokeWidth={1.4} />
      </g>

      {HITGROUPS.map((h) => (
        <text
          key={h.id}
          x={LABELS[h.id].x}
          y={LABELS[h.id].y}
          textAnchor="middle"
          className={clsx("pointer-events-none select-none font-mono text-[9px] uppercase")}
          fill={selected === h.id ? "#f5f3ff" : "rgba(148,163,184,0.55)"}
          letterSpacing="1"
        >
          {h.label}
        </text>
      ))}
    </svg>
  );
}
