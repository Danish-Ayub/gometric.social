import { formatCount, unitLabel, type Unit } from "./count.ts";
import { FOAM } from "./palette.ts";
import { LIFTOFF, SCENE_SECONDS, type Show } from "./show.ts";

export interface Caption { count: number; unit: Unit; by: string | null }

const SIZE = 1080; // square: the most room a post gets on a phone
const CLEAR: [number, number] = [0.05, 0.86];
const PACE = 1.35; // the film moves a little quicker than the live show

const family = () => getComputedStyle(document.documentElement).getPropertyValue("--font") || "sans-serif";

function drawCaption(ctx: CanvasRenderingContext2D, cap: Caption) {
  const u = ctx.canvas.width / 1080;
  const y = 1022 * u;
  ctx.fillStyle = FOAM;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.font = `800 ${40 * u}px ${family()}`;
  const people = `${formatCount(cap.count)} ${unitLabel(cap.unit, cap.count)}`;
  ctx.fillText(cap.by ? `@${cap.by}: ${people}` : people, 52 * u, y, 640 * u);
  ctx.textAlign = "right";
  ctx.font = `600 ${32 * u}px ${family()}`;
  ctx.fillText("gometric.social", 1028 * u, y);
}

export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

function surface(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return { canvas, ctx: canvas.getContext("2d", { alpha: false })! };
}

export async function makeImage(show: Show, cap: Caption, scene: number): Promise<Blob> {
  const size = 1600;
  const { canvas, ctx } = surface(size);
  await show.film(size, CLEAR, 1, async ({ frame, jump }) => {
    jump(scene);
    ctx.drawImage(frame(0), 0, 0);
  });
  drawCaption(ctx, cap);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("Couldn't make the image"))), "image/png"));
}

/** The whole show once through: off the water, then every scene in order. */
export async function makeVideo(show: Show, cap: Caption, onProgress: (p: number) => void): Promise<Blob> {
  const mb = await import("mediabunny");
  const fps = 30;
  if (!(await mb.canEncodeVideo("avc", { width: SIZE, height: SIZE }))) {
    throw new Error("This browser can't make MP4s. Chrome, Edge or Safari can.");
  }
  const { canvas, ctx } = surface(SIZE);
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
  const video = new mb.CanvasSource(canvas, { codec: "avc", bitrate: 10_000_000 });
  output.addVideoTrack(video, { frameRate: fps });
  const audible = await mb.canEncodeAudio("aac");
  const sound = audible ? new mb.AudioBufferSource({ codec: "aac", bitrate: 160_000 }) : null;
  if (sound) output.addAudioTrack(sound);
  await output.start();

  await show.film(SIZE, CLEAR, PACE, async ({ frame, launch, scenes }) => {
    const seconds = (LIFTOFF + scenes * SCENE_SECONDS) / PACE;
    if (sound) {
      const { makeScore } = await import("./score.ts");
      const starts = Array.from({ length: scenes }, (_, i) => (i ? (LIFTOFF + i * SCENE_SECONDS) / PACE : 0));
      await sound.add(makeScore(new OfflineAudioContext(2, 1, 44_100), seconds, starts));
      sound.close();
    }
    launch();
    const total = Math.floor(seconds * fps) - 1; // stop before it loops round
    for (let i = 0; i < total; i++) {
      ctx.drawImage(frame(1 / fps), 0, 0);
      drawCaption(ctx, cap);
      await video.add(i / fps, 1 / fps);
      if (i % 5 === 0) {
        onProgress(i / total);
        await new Promise((r) => setTimeout(r));
      }
    }
  });
  await output.finalize();
  return new Blob([output.target.buffer!], { type: "video/mp4" });
}
