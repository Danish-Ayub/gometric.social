import type { Picture } from "./formation.ts";

const SIZE = 180;

function read(img: HTMLImageElement): Picture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
  // Stretch the contrast: a dim photo makes a dim show.
  const light: number[] = [];
  for (let i = 0; i < data.length; i += 4) light.push(Math.max(data[i], data[i + 1], data[i + 2]));
  light.sort((a, b) => a - b);
  const low = light[Math.floor(light.length * 0.03)];
  const high = Math.max(low + 40, light[Math.floor(light.length * 0.97)]);
  for (let i = 0; i < data.length; i++) if (i % 4 !== 3) data[i] = ((data[i] - low) / (high - low)) * 255;
  return { size: SIZE, rgba: data };
}

function load(src: string, shared: boolean): Promise<Picture> {
  return new Promise((ok, no) => {
    const img = new Image();
    if (shared) img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      try { ok(read(img)); } catch (e) { no(e); }
    };
    img.onerror = () => no(new Error("no picture"));
    img.src = src;
  });
}

/** The public profile photo behind an X handle, straight from the visitor's browser. */
export const profilePhoto = (handle: string) => load(`https://unavatar.io/x/${encodeURIComponent(handle)}?fallback=false`, true);

export async function fromFile(file: File): Promise<Picture> {
  const url = URL.createObjectURL(file);
  try {
    return await load(url, false);
  } finally {
    URL.revokeObjectURL(url);
  }
}
