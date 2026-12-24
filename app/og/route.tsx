import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { crowdSvg } from "@/lib/card";
import { formatCount, parseCount, parseHandle, toUnit, unitLabel } from "@/lib/crowd";
import { INK, RED } from "@/lib/palette";

const W = 1200;
const H = 630;
const font = (name: string) => readFile(join(process.cwd(), "assets", name));

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const home = !q.has("n");
  const n = parseCount(q.get("n") ?? "") ?? 1_000;
  const by = parseHandle(q.get("by"));
  const unit = toUnit(q.get("as"));
  const [wide, text] = await Promise.all([font("ArchivoWide-ExtraBold.ttf"), font("Archivo-SemiBold.ttf")]);
  const number = formatCount(n);
  const { ground, people, back } = crowdSvg(n, W, H);
  const src = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  const layer = { position: "absolute", top: 0, left: 0 } as const;

  // The number stands behind the back row, as in the 3D scene.
  // Commas hang below the line, so longer numbers stand a little higher to keep them in sight.
  const long = number.includes(",");
  const size = Math.min(long ? 240 : 290, 1_080 / (number.length * 0.68));
  const stand = back + size * (long ? -0.11 : 0.02);
  const deep = Math.round(size * 0.07);

  return new ImageResponse(
    <div style={{ width: W, height: H, display: "flex", position: "relative", color: INK, fontFamily: "Text" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" src={src(ground)} width={W} height={H} style={layer} />
      {Array.from({ length: deep + 1 }, (_, i) => deep - i).map((i) => (
        <div
          key={i}
          style={{
            display: "flex", justifyContent: "center", position: "absolute", width: W, left: i * 0.8, top: stand - size * 0.86 - i * 0.55,
            fontFamily: "Wide", fontSize: size, lineHeight: 1, letterSpacing: "-0.035em", color: i ? "#8E120D" : RED,
          }}
        >
          {number}
        </div>
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" src={src(people)} width={W} height={H} style={layer} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", position: "absolute", left: 48, right: 48, top: 32, fontSize: 36 }}>
        <div>{home ? "See what your followers really look like" : by ? `${unitLabel(unit, n)} showed up for @${by}` : `${unitLabel(unit, n)}, if they all showed up`}</div>
        <div style={{ display: "flex", fontSize: 28, fontFamily: "Wide", borderBottom: `5px solid ${RED}` }}>gometric.social</div>
      </div>
    </div>,
    {
      width: W,
      height: H,
      fonts: [
        { name: "Wide", data: wide, weight: 800 },
        { name: "Text", data: text, weight: 600 },
      ],
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=86400" },
    },
  );
}
