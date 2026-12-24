import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { formatCount, parseCount, parseHandle, toUnit, unitLabel } from "@/lib/count";
import { textFormation } from "@/lib/formation";
import { FOAM, LIGHTS, type LightName } from "@/lib/palette";

const W = 1200;
const H = 630;
const SHORE = 474;
const font = (name: string) => readFile(join(process.cwd(), "assets", name));

/** A still of the opening number: same lights, same lake. */
function scene(n: number, light: LightName): string {
  const lights = Math.min(n, 3_000); // finer than this and a preview card can't show it
  const f = textFormation(formatCount(n), lights, { w: 2, h: 0.62 });
  const k = 520;
  const cy = 268;
  const r = Math.max(1.6, Math.min(f.gap * 0.34, 0.021) * k);
  let up = "";
  let down = "";
  for (let i = 0; i < lights; i++) {
    const x = W / 2 + f.at[i * 3] * k;
    const y = cy - f.at[i * 3 + 1] * k;
    up += `M${x.toFixed(1)} ${y.toFixed(1)}h0`;
    const deep = SHORE + 14 + (SHORE - y) * 0.42;
    if (i % 2 === 0) down += `M${(x + Math.sin(deep * 0.35) * 3).toFixed(1)} ${deep.toFixed(1)}v${(4 + r * 2).toFixed(1)}`;
  }
  const ridge = (base: number, tall: number, seed: number) =>
    `M0 ${SHORE}` + Array.from({ length: 61 }, (_, i) => {
      const a = i / 60;
      const y = base - tall * (0.5 + 0.28 * Math.sin(a * 7 + seed) + 0.15 * Math.sin(a * 17 + seed * 2) + 0.07 * Math.sin(a * 41 + seed));
      return `L${i * 20} ${y.toFixed(1)}`;
    }).join("") + `L${W} ${SHORE}Z`;
  const c = LIGHTS[light];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#061221"/><stop offset=".42" stop-color="#0F2840"/><stop offset=".74" stop-color="#2E586C"/><stop offset=".92" stop-color="#A08A78"/><stop offset="1" stop-color="#E9A06C"/></linearGradient>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8A6E60"/><stop offset=".16" stop-color="#2B4656"/><stop offset="1" stop-color="#071420"/></linearGradient>
<linearGradient id="l" gradientUnits="userSpaceOnUse" x1="0" y1="130" x2="0" y2="400"><stop offset="0" stop-color="${c.from}"/><stop offset="1" stop-color="${c.to}"/></linearGradient>
<radialGradient id="g"><stop offset="0" stop-color="${c.to}" stop-opacity=".34"/><stop offset="1" stop-color="${c.to}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${W}" height="${SHORE}" fill="url(#s)"/><rect y="${SHORE}" width="${W}" height="${H - SHORE}" fill="url(#w)"/>
<ellipse cx="600" cy="${cy}" rx="640" ry="260" fill="url(#g)"/>
<path d="${ridge(SHORE - 4, 66, 2)}" fill="#3B4A52"/><path d="${ridge(SHORE + 2, 34, 5)}" fill="#0C1E2B"/>
<g fill="none" stroke="url(#l)" stroke-linecap="round">
<path d="${down}" stroke-width="${(r * 1.3).toFixed(1)}" stroke-opacity=".22" stroke="${c.to}"/>
<path d="${up}" stroke-width="${(r * 5).toFixed(1)}" stroke-opacity=".12"/><path d="${up}" stroke-width="${(r * 2).toFixed(1)}"/></g></svg>`;
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const home = !q.has("n");
  const n = parseCount(q.get("n") ?? "") ?? 1_000;
  const by = parseHandle(q.get("by"));
  const people = q.get("as") === "drones" ? "drones" : unitLabel(toUnit(q.get("as")), n);
  const lights = (Object.hasOwn(LIGHTS, q.get("lights") ?? "") ? q.get("lights") : "ember") as LightName;
  const [bold, text] = await Promise.all([font("Gabarito-ExtraBold.ttf"), font("Gabarito-Medium.ttf")]);

  return new ImageResponse(
    <div style={{ width: W, height: H, display: "flex", position: "relative", color: FOAM, fontFamily: "Text" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" src={`data:image/svg+xml;base64,${Buffer.from(scene(n, lights)).toString("base64")}`} width={W} height={H} style={{ position: "absolute", top: 0, left: 0 }} />
      <div style={{ display: q.has("bare") ? "none" : "flex", justifyContent: "space-between", alignItems: "flex-end", position: "absolute", left: 52, right: 52, bottom: 40 }}>
        <div style={{ display: "flex", fontFamily: "Bold", fontSize: 48 }}>
          {home ? "Your followers, as a drone show" : by ? `${people} of @${by}, one light each` : `${people}, one light each`}
        </div>
        <div style={{ display: "flex", fontSize: 32 }}>gometric.social</div>
      </div>
    </div>,
    {
      width: W,
      height: H,
      fonts: [{ name: "Bold", data: bold, weight: 800 }, { name: "Text", data: text, weight: 500 }],
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=86400" },
    },
  );
}
