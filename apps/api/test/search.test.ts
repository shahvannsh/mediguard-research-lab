import { expect, test } from "vitest";
import { search } from "../src/search";

// SYNTHETIC fixtures: not real publications.
const oa = { results: [{ display_name: "Fixture A", doi: "https://doi.org/10.0000/ABC", authorships: [] }] };
const cr = { message: { items: [{ title: ["Fixture A"], DOI: "10.0000/abc" }, { title: ["Fixture B"] }] } };
const fake = (down?: string) => (async (u: string) => down && u.includes(down)
  ? new Response("", { status: 429 }) : Response.json(u.includes("openalex") ? oa : cr)) as unknown as typeof fetch;

test("merges by DOI, keeps provenance, leaves unknowns null", async () => {
  const r = await search("q", { fetcher: fake() });
  expect(r.papers).toHaveLength(2);
  expect(r.papers[0]).toMatchObject({ sources: ["OpenAlex", "Crossref"], doi: "10.0000/abc", year: null, venue: null });
});

test("reports a provider outage and keeps the other results", async () => {
  const r = await search("q", { fetcher: fake("openalex") });
  expect(r.failed).toEqual(["OpenAlex"]);
  expect(r.papers).toHaveLength(2);
});
