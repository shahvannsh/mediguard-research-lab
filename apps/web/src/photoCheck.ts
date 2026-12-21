/** Quick hints about a photo before it is scanned. These are rough guesses that never block a scan. */
export function hints(gray: ArrayLike<number>, w: number, h: number, origW: number, origH: number): string[] {
  const out: string[] = [];
  if (Math.max(origW, origH) < 800) out.push(`The photo is small (${origW}×${origH} pixels). Small photos, such as pictures saved from websites, usually cannot be read.`);
  let sum = 0, glare = 0;
  for (let i = 0; i < gray.length; i++) { sum += gray[i]; if (gray[i] > 245) glare++; }
  const mean = sum / gray.length;
  if (mean < 60) out.push("The photo looks very dark. Try again in bright, even light.");
  if (glare / gray.length > 0.08) out.push("There may be glare or washed-out areas, which is common on foil. Tilt the pack to avoid reflections.");
  // Sharpness: variance of the Laplacian over the inside of the picture. Low values mean few sharp edges.
  let n = 0, m = 0, m2 = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, v = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
    n++; m += v; m2 += v * v;
  }
  if (n > 0 && m2 / n - (m / n) ** 2 < 40) out.push("The photo may be blurry or lack clear print. Hold steady, move closer and let the camera focus.");
  return out;
}

export async function inspect(file: File): Promise<string[]> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
  const w = Math.max(3, Math.round(bmp.width * scale)), h = Math.max(3, Math.round(bmp.height * scale));
  const ctx = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d")!;
  ctx.drawImage(bmp, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data, gray = new Uint8ClampedArray(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  return hints(gray, w, h, bmp.width, bmp.height);
}
