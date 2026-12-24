"use client";

import { useEffect, useRef } from "react";
import { pictureFormation, textFormation, type Picture } from "@/lib/formation";
import { LIGHTS, type LightName } from "@/lib/palette";

const W = 520;
const H = 320;

/** The same picture drawn with `n` lights, standing still. */
export function Sample({ n, text, picture, lights }: { n: number; text: string; picture: Picture | null; lights: LightName }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const f = picture ? pictureFormation(picture, n, { w: 2, h: 1.12 }) : textFormation(text, n, { w: 1.86, h: 1 });
    const unit = W / 2;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    const wash = ctx.createLinearGradient(0, H * 0.2, 0, H * 0.8);
    wash.addColorStop(0, LIGHTS[lights].from);
    wash.addColorStop(1, LIGHTS[lights].to);
    const r = Math.max(0.75, Math.min(f.gap * 0.34, 0.021) * unit);
    for (let i = 0; i < n; i++) {
      const c = f.colour;
      ctx.fillStyle = c ? `rgb(${[0, 1, 2].map((k) => Math.round(c[i * 4 + k] * c[i * 4 + 3] * 255)).join(" ")})` : wash;
      ctx.beginPath();
      ctx.arc(W / 2 + f.at[i * 3] * unit, H / 2 - f.at[i * 3 + 1] * unit, r, 0, 7);
      ctx.fill();
    }
  }, [n, text, picture, lights]);
  return <canvas ref={ref} width={W} height={H} aria-hidden />;
}
