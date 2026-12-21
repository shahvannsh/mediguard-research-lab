import { expect, test } from "vitest";
import { hints } from "./photoCheck";

const W = 64, H = 64;
const fill = (f: (x: number, y: number) => number) => Uint8ClampedArray.from({ length: W * H }, (_, i) => f(i % W, Math.floor(i / W)));
const has = (list: string[], word: string) => list.some((t) => t.includes(word));

test("sharp, well-lit photo gets no hints", () => {
  expect(hints(fill((x, y) => ((x >> 1) + (y >> 1)) % 2 ? 200 : 90), W, H, 2000, 1500)).toEqual([]);
});
test("flat photo is flagged as blurry", () => expect(has(hints(fill(() => 128), W, H, 2000, 1500), "blurry")).toBe(true));
test("dark photo is flagged", () => expect(has(hints(fill((x, y) => ((x + y) % 2 ? 30 : 10)), W, H, 2000, 1500), "dark")).toBe(true));
test("glare is flagged", () => expect(has(hints(fill((x) => (x < 20 ? 255 : (x % 2 ? 190 : 90))), W, H, 2000, 1500), "glare")).toBe(true));
test("small photo is flagged", () => expect(has(hints(fill((x, y) => ((x + y) % 2 ? 200 : 90)), W, H, 300, 300), "small")).toBe(true));
