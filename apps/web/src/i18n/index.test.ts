import { expect, test } from "vitest";
import { en } from "./en";
import { hi } from "./hi";
import { mr } from "./mr";
import { LOCALE_OPTIONS, t } from "./index";

test("looks up English strings and interpolates placeholders", () => {
  expect(t("verdict.warning_signs", "en")).toBe("Warning signs found");
  expect(t("checking.elapsed", "en", { elapsed: "5s" })).toBe("Time elapsed: 5s");
  expect(t("dash.usageCount", "en", { used: 3, limit: 20 })).toBe("3 of 20");
});

test("falls back to English when Hindi or Marathi keys are empty", () => {
  expect(Object.keys(hi).length).toBe(0);
  expect(Object.keys(mr).length).toBe(0);
  expect(t("verdict.no_warning_signs_found", "hi")).toBe(en["verdict.no_warning_signs_found"]);
  expect(t("verdict.no_warning_signs_found", "mr")).toBe(en["verdict.no_warning_signs_found"]);
  expect(LOCALE_OPTIONS.find((o) => o.code === "hi")?.reviewed).toBe(false);
  expect(LOCALE_OPTIONS.find((o) => o.code === "mr")?.reviewed).toBe(false);
});

test("verdict and disclaimer strings keep required safety caveats and avoid forbidden claims", () => {
  expect(en["verdict.no_warning_signs_found"]).toContain("(this does not prove the medicine is genuine)");
  expect(en["footer.disclaimer"]).toContain("cannot prove that a medicine is genuine or safe");
  expect(en["ai.consent"]).toContain("cannot tell whether a medicine is genuine and cannot lower a warning");
  expect(en["help.opt4.text"]).toContain("112");
  expect(en["data.notOfficial"]).toContain("not an official CDSCO or WHO service");

  // Ensure no standalone forbidden reassurance words or banned jargon appear in user-facing copy.
  const all = Object.values(en).join("\n");
  expect(all).not.toMatch(/\b(authentic|original|verified|legit|trusted result|passed)\b/i);
  expect(all).not.toMatch(/\b(GS1|GTIN|OCR|NSQ)\b/);
});
