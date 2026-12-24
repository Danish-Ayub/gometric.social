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
  const src = `data:image/svg+xml;base64,${Buffer.from(crowdSvg(n, W, H)).toString("base64")}`;

  return new ImageResponse(
    <div style={{ width: W, height: H, display: "flex", position: "relative", color: INK, fontFamily: "Text" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" src={src} width={W} height={H} style={{ position: "absolute", top: 0, left: 0 }} />
      <div style={{ display: "flex", flexDirection: "column", position: "absolute", left: 52, top: 36 }}>
        <div style={{ fontFamily: "Wide", fontSize: number.length > 9 ? 92 : 124, letterSpacing: "-0.03em", lineHeight: 1 }}>{number}</div>
        <div style={{ fontSize: 38, marginTop: 8 }}>
          {home ? "followers is a lot of people. See yours." : by ? `${unitLabel(unit, n)} showed up for @${by}` : `${unitLabel(unit, n)}, if they all showed up`}
        </div>
      </div>
      <div style={{ display: "flex", position: "absolute", left: 52, bottom: 40, fontSize: 30, fontFamily: "Wide", borderBottom: `6px solid ${RED}` }}>
        gometric.social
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
