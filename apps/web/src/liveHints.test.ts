import { expect, test } from "vitest";
import { Steady, guidance, readText } from "./liveHints";

test("reads batch and expiry, with the label before or after Lot", () => {
  expect(readText("B.No: AB123\nMFG 01/2025\nEXP: 12/2027")).toEqual({ batch: "AB123", expiry: "12/2027" });
  expect(readText("Lot: 203265\nEXP 10/2030").batch).toBe("203265");
  expect(readText("Batch: tablets").batch).toBeNull();           // an ordinary word is not a batch
  expect(readText("nothing useful here")).toEqual({ batch: null, expiry: null });
});

test("capture is ready only after a steady, repeated reading", () => {
  const s = new Steady();
  s.push({ code: false, batch: "AB123", expiry: "12/2027" }); expect(s.ready).toBe(false);
  s.push({ code: false, batch: "XX999", expiry: "12/2027" }); expect(s.ready).toBe(false);   // flickering reads do not count
  s.push({ code: false, batch: "AB123", expiry: "12/2027" }); expect(s.ready).toBe(true);
  const c = new Steady(); c.push({ code: true, batch: null, expiry: null }); expect(c.ready).toBe(false);
  c.push({ code: true, batch: null, expiry: null }); expect(c.ready).toBe(true);
  c.reset(); expect(c.ready).toBe(false);
});

test("guidance is short and prefers a sharpness hint over generic advice", () => {
  expect(guidance({ code: false, batch: null, expiry: null }, ["The photo may be blurry."])).toBe("The photo may be blurry.");
  expect(guidance({ code: true, batch: "A1B2", expiry: null }, [])).toMatch(/steady/);
});
