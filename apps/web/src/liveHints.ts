/** Fast, rough reading of live camera text. It only guides the user; the real check is done on the captured photo. */
const BATCH = /(?:\bB\.?\s?NO\.?|\bBATCH\s*(?:NO\.?)?|\bLOT\b|\bBN\b)\s*[:.-]?\s*([A-Z0-9][A-Z0-9/-]{2,19})/i;
const EXPIRY = /\bEXP(?:IRY)?\.?\s*(?:DATE|DT)?\.?\s*[:.-]?\s*((?:\d{1,2}\s*[/.-]\s*\d{2,4})|(?:[A-Z]{3}[A-Z]*[ /.-]*\d{2,4}))/i;

export type Seen = { code: boolean; batch: string | null; expiry: string | null };
export function readText(text: string): { batch: string | null; expiry: string | null } {
  const b = BATCH.exec(text)?.[1]?.toUpperCase() ?? null;
  const e = EXPIRY.exec(text)?.[1]?.replace(/\s+/g, "") ?? null;
  return { batch: b && /\d/.test(b) ? b : null, expiry: e }; // a batch with no digit is usually an ordinary word
}

/** Says when a view has been steady and complete enough to capture. */
export class Steady {
  private history: Seen[] = [];
  push(s: Seen) { this.history = [...this.history, s].slice(-3); }
  reset() { this.history = []; }
  /** A code seen in two of the last three looks, or the same batch and expiry seen twice. */
  get ready(): boolean {
    const h = this.history;
    if (h.filter((x) => x.code).length >= 2) return true;
    const keys = h.filter((x) => x.batch && x.expiry).map((x) => `${x.batch}|${x.expiry}`);
    return keys.some((k) => keys.filter((j) => j === k).length >= 2);
  }
}

export function guidance(s: Seen, sharpHints: string[]): string {
  if (s.code && (s.batch || s.expiry)) return "Looks good. Hold steady…";
  if (sharpHints.length) return sharpHints[0];
  if (!s.code && !s.batch && !s.expiry) return "Move closer to the batch number, expiry date or QR code, and hold steady.";
  if (!s.expiry && !s.code) return "Batch seen. Move the expiry date into view.";
  return "Almost there. Keep the print in view.";
}
