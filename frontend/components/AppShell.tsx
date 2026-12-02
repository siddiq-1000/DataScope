"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Crosshair,
  DoorOpen,
  Gamepad2,
  Gauge,
  Home,
  Target,
  Waves,
} from "lucide-react";
import { API_URL } from "@/lib/api";

const NAV = [
  { href: "/", label: "Home", icon: Home, code: "00" },
  { href: "/predictor", label: "Win Predictor", icon: Gauge, code: "01" },
  { href: "/weapons", label: "Weapon Lab", icon: Crosshair, code: "02" },
  { href: "/accuracy", label: "Accuracy Lab", icon: Target, code: "03" },
  { href: "/wallbang", label: "Wallbang Lab", icon: Waves, code: "04" },
  { href: "/maps", label: "Map & Doors", icon: DoorOpen, code: "05" },
  { href: "/history", label: "History & Models", icon: BarChart3, code: "06" },
  { href: "/simulator", label: "Simulator", icon: Gamepad2, code: "07" },
];

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

/** Big, high-contrast call-to-action that opens the Simulator straight into game mode. */
function SimulatorButton({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();
  const active = pathname.startsWith("/simulator");
  return (
    <Link
      href="/simulator"
      className={clsx(
        "group flex items-center justify-center gap-2 rounded-xl font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white",
        compact ? "whitespace-nowrap px-4 py-2 text-sm" : "w-full px-4 py-3 text-[15px]",
        active
          ? "bg-white text-ink-950 shadow-[0_0_22px_rgba(255,255,255,0.35)]"
          : "bg-neon-cyan text-ink-950 shadow-[0_0_22px_rgba(34,211,238,0.45)] hover:brightness-110",
      )}
    >
      <Gamepad2 className={compact ? "h-4 w-4" : "h-5 w-5"} strokeWidth={2.2} />
      <span>{active ? "Simulator open" : "Play Simulator"}</span>
    </Link>
  );
}

function Logo() {
  return (
    <Link href="/" className="group flex items-center gap-3">
      <span className="relative grid h-9 w-9 place-items-center rounded-lg border border-neon-blue/40 bg-neon-blue/10 shadow-glow">
        <Crosshair className="h-5 w-5 text-neon-blue" strokeWidth={1.6} />
        <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-neon-green shadow-[0_0_8px_#34d399]" />
      </span>
      <span>
        <span className="block text-[15px] font-semibold tracking-[0.18em] text-white">DATASCOPE</span>
        <span className="block font-mono text-[8px] uppercase tracking-[0.28em] text-neon-blue/60">
          CS:GO analytics lab
        </span>
      </span>
    </Link>
  );
}

function ModelStatus() {
  const [online, setOnline] = useState<boolean | null>(null);
  const [meta, setMeta] = useState<{ xgboost_version?: string; feature_count?: number }>({});

  useEffect(() => {
    let alive = true;
    fetch(`${API_URL}/health`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("offline"))))
      .then((d) => {
        if (!alive) return;
        setOnline(true);
        setMeta(d);
      })
      .catch(() => alive && setOnline(false));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="rounded-lg border border-ink-600/70 bg-ink-850/70 p-3">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-slate-500">Model</span>
        <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em]">
          <span
            className={clsx(
              "h-1.5 w-1.5 rounded-full",
              online === true && "bg-neon-green shadow-[0_0_8px_#34d399]",
              online === false && "bg-neon-red",
              online === null && "animate-pulse bg-slate-500",
            )}
          />
          <span className={online === false ? "text-neon-red" : "text-slate-400"}>
            {online === null ? "linking" : online ? "live" : "offline"}
          </span>
        </span>
      </div>
      <div className="mt-2 flex items-baseline justify-between">
        <span className="text-sm font-semibold text-slate-200">XGBoost</span>
        <span className="font-mono text-[10px] text-slate-500">v{meta.xgboost_version ?? "2.1.3"}</span>
      </div>
      <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-600">
        {meta.feature_count ?? 103} features · SHAP on
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-ink-600/50 bg-ink-900/80 px-4 py-5 backdrop-blur lg:flex">
        <Logo />
        <div className="mt-6">
          <SimulatorButton />
        </div>
        <div className="mt-6 flex-1">
          <div className="mb-2 px-2 font-mono text-[10px] uppercase tracking-[0.24em] text-slate-400">Navigation</div>
          <nav className="space-y-1.5">
            {NAV.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={clsx(
                    "group flex items-center gap-3 rounded-lg border px-3 py-2.5 text-[14px] font-medium transition",
                    active
                      ? "border-neon-cyan/70 bg-neon-cyan/15 text-white shadow-[inset_3px_0_0_#22d3ee]"
                      : "border-ink-600/70 bg-ink-850/60 text-slate-200 hover:border-neon-cyan/60 hover:bg-ink-800 hover:text-white",
                  )}
                >
                  <Icon
                    className={clsx("h-[18px] w-[18px]", active ? "text-neon-cyan" : "text-slate-300 group-hover:text-white")}
                    strokeWidth={1.9}
                  />
                  <span className="flex-1">{item.label}</span>
                  <span className="font-mono text-[10px] text-slate-500">{item.code}</span>
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="space-y-3">
          <ModelStatus />
          <div className="px-1 font-mono text-[9px] leading-relaxed text-slate-600">
            DataScope v1.0 · CS:GO (not CS2)
            <br />
            Simplified lab physics
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-ink-600/50 bg-ink-950/85 backdrop-blur">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3 lg:hidden">
              <Logo />
            </div>
            <div className="hidden items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500 lg:flex">
              <Activity className="h-3.5 w-3.5 text-neon-green" />
              <span>Telemetry</span>
              <span className="text-slate-700">/</span>
              <span className="text-slate-300">
                {NAV.find((n) => isActive(pathname, n.href))?.label ?? "Lab"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <SimulatorButton compact />
              <span className="chip hidden max-w-[260px] sm:inline-flex" title={`API ${API_URL}`}>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-neon-green" />
                <span className="truncate">API {API_URL.replace(/^https?:\/\//, "")}</span>
              </span>
              <span className="chip hidden border-neon-purple/40 text-neon-purple sm:inline-flex">XGB · 103F</span>
            </div>
          </div>
          <nav className="flex gap-1.5 overflow-x-auto px-3 pb-3 lg:hidden">
            {NAV.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={clsx(
                    "flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-[13px] font-medium",
                    active
                      ? "border-neon-cyan bg-neon-cyan/20 text-white"
                      : "border-ink-600 bg-ink-850 text-slate-200",
                  )}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.9} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        <footer className="border-t border-ink-700/60 px-6 py-4 font-mono text-[9px] uppercase tracking-[0.18em] text-slate-600">
          DataScope · trained on CS:GO round data · lab physics are simplified approximations · not affiliated with Valve
        </footer>
      </div>
    </div>
  );
}
