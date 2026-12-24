import type { CrowdEngine } from "./engine.ts";
import { formatCount, unitLabel, type Unit } from "./crowd.ts";
import { INK, RED } from "./palette.ts";

export interface Caption {
  count: number;
  unit: Unit;
  by: string | null;
}

const family = () => getComputedStyle(document.documentElement).getPropertyValue("--font-archivo") || "sans-serif";

function drawCaption(ctx: CanvasRenderingContext2D, w: number, h: number, cap: Caption, count: number) {
  const u = w / 1280;
  ctx.fillStyle = INK;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fontStretch = "expanded";
  ctx.font = `800 ${100 * u}px ${family()}`;
  ctx.fillText(formatCount(count), 48 * u, 128 * u);
  ctx.fontStretch = "normal";
  ctx.font = `600 ${36 * u}px ${family()}`;
  const who = unitLabel(cap.unit, count);
  ctx.fillText(cap.by ? `${who} of @${cap.by}, at true scale` : `${who}, at true scale`, 53 * u, 178 * u);
  ctx.font = `700 ${32 * u}px ${family()}`;
  ctx.textAlign = "right";
  ctx.fillText("gometric.social", w - 48 * u, 74 * u);
  ctx.fillStyle = RED;
  ctx.fillRect(w - 48 * u - ctx.measureText("gometric.social").width, 84 * u, ctx.measureText("gometric.social").width, 5 * u);
}

export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

function surface(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  return { canvas, ctx };
}

export async function makeImage(engine: CrowdEngine, cap: Caption): Promise<Blob> {
  const w = 1920;
  const h = 1080;
  const { canvas, ctx } = surface(w, h);
  await engine.film(w, h, async (frame) => {
    ctx.drawImage(frame({ dt: 0, count: cap.count }), 0, 0);
  });
  drawCaption(ctx, w, h, cap, cap.count);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("Couldn't make the image"))), "image/png"));
}

/** Nine seconds: they arrive, you see them from the stage, then the camera climbs. */
export async function makeVideo(
  engine: CrowdEngine,
  cap: Caption,
  onProgress: (p: number) => void,
): Promise<Blob> {
  const mb = await import("mediabunny");
  const w = 1280;
  const h = 720;
  const fps = 30;
  const total = 9 * fps;
  if (!(await mb.canEncodeVideo("avc", { width: w, height: h }))) {
    throw new Error("This browser can't make MP4s. Chrome, Edge or Safari can.");
  }
  const { canvas, ctx } = surface(w, h);
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
  const video = new mb.CanvasSource(canvas, { codec: "avc", bitrate: 9_000_000 });
  output.addVideoTrack(video, { frameRate: fps });

  let sound: { source: InstanceType<typeof mb.AudioBufferSource>; buffer: AudioBuffer } | null = null;
  if (await mb.canEncodeAudio("aac")) {
    const { makeApplause } = await import("./applause.ts");
    const audio = new OfflineAudioContext(1, 1, 48_000);
    const source = new mb.AudioBufferSource({ codec: "aac", bitrate: 128_000 });
    output.addAudioTrack(source);
    sound = { source, buffer: makeApplause(audio, cap.count, total / fps) };
  }

  await output.start();
  if (sound) {
    await sound.source.add(sound.buffer);
    sound.source.close();
  }
  await engine.film(w, h, async (frame) => {
    frame({ dt: 0, view: "stage", count: 1, cheer: 8.6 });
    for (let i = 0; i < total; i++) {
      const t = i / fps;
      const arriving = Math.min(1, t / 2.4);
      const count = Math.max(1, Math.round(Math.exp(Math.log(cap.count) * (1 - (1 - arriving) ** 2.2))));
      const shot = frame({ dt: 1 / fps, count: arriving >= 1 ? cap.count : count, view: i === Math.round(3.9 * fps) ? "drone" : undefined });
      ctx.drawImage(shot, 0, 0);
      drawCaption(ctx, w, h, cap, arriving >= 1 ? cap.count : count);
      await video.add(t, 1 / fps);
      if (i % 5 === 0) {
        onProgress(i / total);
        await new Promise((r) => setTimeout(r));
      }
    }
  });
  await output.finalize();
  return new Blob([output.target.buffer!], { type: "video/mp4" });
}
