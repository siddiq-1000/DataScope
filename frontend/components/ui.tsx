"use client";

import clsx from "clsx";
import type { ReactNode } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";

export function Panel({
  children,
  className,
  title,
  eyebrow,
  actions,
  bodyClassName,
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  bodyClassName?: string;
}) {
  return (
    <section className={clsx("panel corner-brackets", className)}>
      {(title || eyebrow || actions) && (
        <header className="panel-header">
          <div>
            {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
            {title && <h2 className="hud-title">{title}</h2>}
          </div>
          {actions}
        </header>
      )}
      <div className={clsx("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  unit,
  accent = "blue",
  hint,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  accent?: "blue" | "purple" | "green" | "amber" | "red" | "slate";
  hint?: string;
}) {
  const colors: Record<string, string> = {
    blue: "text-neon-blue",
    purple: "text-neon-purple",
    green: "text-neon-green",
    amber: "text-neon-amber",
    red: "text-neon-red",
    slate: "text-slate-200",
  };
  return (
    <div className="rounded-lg border border-ink-600/60 bg-ink-850/70 px-3 py-2.5" title={hint}>
      <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-slate-500">{label}</div>
      <div className={clsx("mt-1 font-mono text-xl tabular-nums", colors[accent])}>
        {value}
        {unit && <span className="ml-1 text-[11px] text-slate-500">{unit}</span>}
      </div>
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="field-label">
        <span>{label}</span>
        <span className="field-value">{format ? format(value) : value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="my-2"
      />
      {hint && <span className="mt-0.5 block text-[10px] text-slate-500">{hint}</span>}
    </label>
  );
}

export function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  suffix,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  suffix?: string;
}) {
  return (
    <label className="block">
      <span className="field-label">
        <span>{label}</span>
        {suffix && <span className="text-[9px] text-slate-500">{suffix}</span>}
      </span>
      <input
        type="number"
        className="input"
        value={Number.isFinite(value) ? value : 0}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const next = Number(e.target.value);
          onChange(Number.isFinite(next) ? Math.max(min, Math.min(max, next)) : min);
        }}
      />
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-ink-600/60 bg-ink-850/60 px-3 py-2 text-left transition hover:border-ink-500"
    >
      <span>
        <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-slate-300">{label}</span>
        {hint && <span className="block text-[10px] text-slate-500">{hint}</span>}
      </span>
      <span
        className={clsx(
          "relative h-5 w-9 shrink-0 rounded-full border transition",
          checked ? "border-neon-blue/70 bg-neon-blue/30" : "border-ink-500 bg-ink-700",
        )}
      >
        <span
          className={clsx(
            "absolute top-0.5 h-3.5 w-3.5 rounded-full transition-all",
            checked ? "left-[18px] bg-neon-blue shadow-glow" : "left-0.5 bg-slate-500",
          )}
        />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={clsx("flex flex-wrap gap-1 rounded-lg border border-ink-600/60 bg-ink-850/60 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={clsx(
            "flex-1 rounded-md px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] transition",
            value === o.value
              ? "bg-neon-blue/15 text-neon-blue shadow-[inset_0_0_0_1px_rgba(56,189,248,0.35)]"
              : "text-slate-400 hover:text-slate-200",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SideBadge({ side }: { side: "CT" | "T" }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider",
        side === "CT" ? "bg-neon-blue/15 text-neon-blue" : "bg-neon-amber/15 text-neon-amber",
      )}
    >
      {side}
    </span>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-neon-red/30 bg-neon-red/5 px-3 py-2 text-xs text-neon-red">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">
        <div className="font-semibold">Request failed</div>
        <div className="text-[11px] text-neon-red/80">{message}</div>
        {onRetry && (
          <button onClick={onRetry} className="mt-1 underline underline-offset-2">
            Retry
          </button>
        )}
      </div>
    </div>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin text-neon-blue" />
      {label}
    </div>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-ink-600/50 bg-ink-900/50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
      {children}
    </p>
  );
}
