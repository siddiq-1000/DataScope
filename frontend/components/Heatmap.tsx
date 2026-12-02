"use client";

import { useEffect, useRef } from "react";
import type { ShotPoint } from "@/lib/ballistics";

const X_MIN = -55;
const X_MAX = 55;
const Y_MIN = -105;
const Y_MAX = 55;

function toPx(x: number, y: number, w: number, h: number) {
  const px = ((x - X_MIN) / (X_MAX - X_MIN)) * w;
  const py = ((Y_MAX - y) / (Y_MAX - Y_MIN)) * h;
  return [px, py] as const;
}

export function Heatmap({ points, height = 420 }: { points: ShotPoint[]; height?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const parentWidth = canvas.parentElement?.clientWidth ?? 420;
    const width = Math.min(parentWidth, 460);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // grid
    ctx.strokeStyle = "rgba(56,189,248,0.07)";
    ctx.lineWidth = 1;
    for (let gx = X_MIN; gx <= X_MAX; gx += 10) {
      const [px] = toPx(gx, 0, width, height);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
    }
    for (let gy = Y_MIN; gy <= Y_MAX; gy += 10) {
      const [, py] = toPx(0, gy, width, height);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
      ctx.stroke();
    }

    // silhouette
    const body = (fill: string, stroke: string) => {
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      const rect = (x0: number, y0: number, w: number, h: number, r = 6) => {
        const [px, py] = toPx(x0, y0 + h, width, height);
        const [px2] = toPx(x0 + w, 0, width, height);
        const [, py2] = toPx(0, y0, width, height);
        ctx.beginPath();
        ctx.roundRect(px, py, px2 - px, py2 - py, r);
        ctx.fill();
        ctx.stroke();
      };
      const [hx, hy] = toPx(0, 33, width, height);
      const headR = (9.5 / (X_MAX - X_MIN)) * width;
      ctx.beginPath();
      ctx.arc(hx, hy, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      rect(-5, 15, 10, 9, 2);
      rect(-20, -15, 40, 30, 5);
      rect(-16, -35, 32, 20, 4);
      rect(-36, -20, 16, 35, 6);
      rect(20, -20, 16, 35, 6);
      rect(-18, -95, 16, 60, 5);
      rect(2, -95, 16, 60, 5);
    };
    body("rgba(15,23,42,0.85)", "rgba(56,189,248,0.28)");

    // density buffer
    const off = document.createElement("canvas");
    off.width = width;
    off.height = height;
    const octx = off.getContext("2d");
    if (!octx) return;
    for (const p of points) {
      const [px, py] = toPx(p.x, p.y, width, height);
      const r = 10;
      const grad = octx.createRadialGradient(px, py, 0, px, py, r);
      grad.addColorStop(0, "rgba(255,255,255,0.30)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      octx.fillStyle = grad;
      octx.beginPath();
      octx.arc(px, py, r, 0, Math.PI * 2);
      octx.fill();
    }
    const img = octx.getImageData(0, 0, width, height);
    const out = ctx.createImageData(width, height);
    for (let i = 0; i < img.data.length; i += 4) {
      const a = img.data[i + 3];
      if (a < 6) continue;
      const t = Math.min(1, a / 90);
      let r: number, g: number, b: number;
      if (t < 0.5) {
        const k = t / 0.5;
        r = 56 + (167 - 56) * k;
        g = 189 + (139 - 189) * k;
        b = 248 + (250 - 248) * k;
      } else {
        const k = (t - 0.5) / 0.5;
        r = 167 + (251 - 167) * k;
        g = 139 + (191 - 139) * k;
        b = 250 + (36 - 250) * k;
      }
      out.data[i] = r;
      out.data[i + 1] = g;
      out.data[i + 2] = b;
      out.data[i + 3] = Math.min(235, 60 + t * 195);
    }
    const overlay = document.createElement("canvas");
    overlay.width = width;
    overlay.height = height;
    overlay.getContext("2d")?.putImageData(out, 0, 0);
    ctx.globalAlpha = 0.9;
    ctx.drawImage(overlay, 0, 0);
    ctx.globalAlpha = 1;

    // aim point
    const [ax, ay] = toPx(0, 0, width, height);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ax - 7, ay);
    ctx.lineTo(ax + 7, ay);
    ctx.moveTo(ax, ay - 7);
    ctx.lineTo(ax, ay + 7);
    ctx.stroke();

    ctx.fillStyle = "rgba(148,163,184,0.6)";
    ctx.font = "9px ui-monospace, monospace";
    ctx.fillText("50 cm", 8, height - 8);
  }, [points, height]);

  return (
    <div className="flex w-full justify-center">
      <canvas ref={ref} className="rounded-lg border border-ink-600/60 bg-ink-950/70" />
    </div>
  );
}
