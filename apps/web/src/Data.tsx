import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiUrl } from "./api";
import { Badge } from "./components/Badge";
import { Banner } from "./components/Banner";
import { Button } from "./components/Button";
import { Card } from "./components/Card";
import { Field, Input, Select } from "./components/Field";
import { IconDatabase, IconExternalLink, IconSearch, IconShieldInfo } from "./components/Icons";
import { useI18n } from "./i18n/context";
import type { MessageKey } from "./i18n/types";
import { safeOfficialUrl } from "./scanView";

type Summary = {
  records: number;
  latestMonth: string | null;
  earliestMonth: string | null;
  byAuthority: Record<string, number>;
  byKind: Record<string, number>;
  months: { month: string; count: number }[];
  loadedAt: string | null;
};

type Row = { product: string; batch: string; manufacturer: string; kind: string; month: string; authority: string; source: string };
type Result = { total: number; page: number; pageSize: number; capped: boolean; rows: Row[] };

const KIND_KEY: Record<string, MessageKey> = {
  spurious: "data.kind.spurious",
  nsq: "data.kind.nsq",
};

const SOURCES: [MessageKey, string, MessageKey][] = [
  ["data.source1.name", "https://cdsco.gov.in/opencms/opencms/en/Notifications/Alerts/", "data.source1.desc"],
  ["data.source2.name", "https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug", "data.source2.desc"],
  [
    "data.source3.name",
    "https://www.who.int/news/item/31-08-2021-medical-product-alert-n-5-2021-falsified-covishield-vaccine",
    "data.source3.desc",
  ],
];

export function Data({ token }: { token: string }) {
  const { t } = useI18n();
  const [sum, setSum] = useState<Summary | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [msg, setMsg] = useState("");
  const [f, setF] = useState({ q: "", kind: "", authority: "", month: "" });
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const get = useCallback(
    async (path: string) => {
      const r = await fetch(apiUrl(`/data/${path}`), { headers: { authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error(r.status === 429 ? t("data.err429") : t("data.errLoad"));
      return r.json();
    },
    [token, t],
  );

  const run = useCallback(
    async (filters: typeof f, p: number) => {
      setBusy(true);
      setMsg("");
      try {
        setRes(await get(`search?${new URLSearchParams({ ...filters, page: String(p) })}`));
      } catch (e) {
        setMsg((e as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [get],
  );

  useEffect(() => {
    get("summary").then(setSum, (e: Error) => setMsg(e.message));
    run({ q: "", kind: "", authority: "", month: "" }, 1);
  }, [get, run]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    run(f, 1);
  };

  const go = (p: number) => {
    setPage(p);
    run(f, p);
  };

  const empty = sum !== null && sum.records === 0;
  const maxPage = res ? Math.min(40, Math.ceil(res.total / res.pageSize)) : 1;

  return (
    <section className="space-y-5">
      <Card variant="hero" className="space-y-2">
        <h1>{t("data.title")}</h1>
        <p className="max-w-2xl text-(--muted)">{t("data.subtitle")}</p>
      </Card>

      {msg && (
        <Banner tone="danger" role="alert">
          {msg}
        </Banner>
      )}

      {empty && (
        <Banner tone="warning" role="status" title={t("data.emptyTitle")}>
          {t("data.emptyBody")}
        </Banner>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="space-y-1">
          <h2 className="flex items-center gap-2 text-base font-semibold text-(--muted)">
            <IconDatabase size={18} className="text-(--accent)" />
            <span>{t("data.entriesLoaded")}</span>
          </h2>
          <p className="text-3xl font-bold text-(--ink)">{sum ? sum.records.toLocaleString() : "…"}</p>
          {sum && sum.records > 0 && (
            <p className="text-sm text-(--muted)">
              {t("data.range", {
                earliest: sum.earliestMonth ?? "",
                latest: sum.latestMonth ?? "",
                loadedAt: sum.loadedAt ?? "",
              })}
            </p>
          )}
        </Card>

        <Card className="space-y-2">
          <h2 className="text-base font-semibold text-(--muted)">{t("data.bySource")}</h2>
          {sum && Object.keys(sum.byAuthority).length > 0 ? (
            <ul className="space-y-1">
              {Object.entries(sum.byAuthority).map(([a, n]) => (
                <li key={a} className="flex justify-between gap-2">
                  <span>{a === "DEMO" ? t("data.demoLabel") : a}</span>
                  <span className="font-semibold">{n.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-(--muted)">{sum ? "0" : "…"}</p>
          )}
        </Card>

        <Card className="space-y-2">
          <h2 className="text-base font-semibold text-(--muted)">{t("data.byType")}</h2>
          {sum && Object.keys(sum.byKind).length > 0 ? (
            <ul className="space-y-1">
              {Object.entries(sum.byKind).map(([k, n]) => (
                <li key={k} className="flex justify-between gap-2">
                  <span>{KIND_KEY[k] ? t(KIND_KEY[k]) : k}</span>
                  <span className="font-semibold">{n.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-(--muted)">{sum ? "0" : "…"}</p>
          )}
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">{t("data.sourcesTitle")}</h2>
        <ul className="space-y-3">
          {SOURCES.map(([nameKey, url, descKey]) => (
            <li key={nameKey} className="space-y-0.5 rounded-xl border border-(--line) bg-(--panel-2)/40 p-3">
              <a className="inline-flex min-h-11 items-center gap-1.5 font-semibold link" href={url} target="_blank" rel="noreferrer">
                <span>{t(nameKey)}</span>
                <IconExternalLink size={16} />
              </a>
              <p className="text-sm text-(--muted)">{t(descKey)}</p>
            </li>
          ))}
        </ul>
        <Banner tone="info" title={t("footer.notOfficial")}>
          <p className="text-sm text-(--ink)">{t("data.notOfficial")}</p>
        </Banner>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <IconShieldInfo size={20} className="text-(--accent)" />
            <span>{t("data.howTitle")}</span>
          </h2>
          <ul className="list-disc space-y-1.5 pl-5 text-(--muted)">
            <li>{t("data.how1")}</li>
            <li>{t("data.how2")}</li>
            <li>{t("data.how3")}</li>
          </ul>
        </Card>
        <Card className="space-y-2">
          <h2 className="text-lg font-semibold">{t("data.cannotTitle")}</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-(--muted)">
            <li>{t("data.cannot1")}</li>
            <li>{t("data.cannot2")}</li>
            <li>{t("data.cannot3")}</li>
          </ul>
        </Card>
      </div>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">{t("data.searchTitle")}</h2>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 md:grid-cols-5">
          <Field label={t("data.filterQ")} className="sm:col-span-2">
            {(id) => (
              <Input
                id={id}
                value={f.q}
                maxLength={100}
                onChange={(e) => setF({ ...f, q: e.target.value })}
              />
            )}
          </Field>
          <Field label={t("data.filterKind")}>
            {(id) => (
              <Select id={id} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
                <option value="">{t("data.filterAll")}</option>
                <option value="spurious">{t("data.filterSpurious")}</option>
                <option value="nsq">{t("data.filterNsq")}</option>
              </Select>
            )}
          </Field>
          <Field label={t("data.filterAuthority")}>
            {(id) => (
              <Select id={id} value={f.authority} onChange={(e) => setF({ ...f, authority: e.target.value })}>
                <option value="">{t("data.filterAll")}</option>
                <option>CDSCO</option>
                <option>WHO</option>
              </Select>
            )}
          </Field>
          <Field label={t("data.filterMonth")}>
            {(id) => (
              <Select id={id} value={f.month} onChange={(e) => setF({ ...f, month: e.target.value })}>
                <option value="">{t("data.filterAll")}</option>
                {sum?.months.map((m) => (
                  <option key={m.month} value={m.month}>
                    {m.month} ({m.count})
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="flex flex-wrap gap-2 sm:col-span-2 md:col-span-5">
            <Button type="submit" disabled={busy}>
              <IconSearch size={18} />
              <span>{t("data.searchBtn")}</span>
            </Button>
            {(f.q || f.kind || f.authority || f.month) && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  const emptyFilters = { q: "", kind: "", authority: "", month: "" };
                  setF(emptyFilters);
                  setPage(1);
                  run(emptyFilters, 1);
                }}
              >
                {t("data.resetFilters")}
              </Button>
            )}
          </div>
        </form>

        <p role="status" className="text-sm font-medium text-(--muted)">
          {busy
            ? t("data.searching")
            : res
              ? res.total === 1
                ? t("data.resultOne", { total: res.total.toLocaleString() })
                : t("data.resultMany", { total: res.total.toLocaleString() })
              : ""}
          {res?.capped ? ` ${t("data.capped")}` : ""}
        </p>

        {busy && !res && (
          <div className="space-y-2" aria-hidden="true">
            <div className="mg-skeleton h-16 w-full" />
            <div className="mg-skeleton h-16 w-full" />
            <div className="mg-skeleton h-16 w-full" />
          </div>
        )}

        {res && res.rows.length > 0 && (
          <>
            {/* Mobile stacked card view: zero sideways scrolling at 360px */}
            <ul className="space-y-3 sm:hidden">
              {res.rows.map((r, i) => {
                const link = safeOfficialUrl(r.source);
                return (
                  <li key={i} className="space-y-2 rounded-xl border border-(--line) bg-(--panel-2)/40 p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-(--ink)">{r.product}</p>
                        {r.manufacturer && <p className="text-sm text-(--muted)">{r.manufacturer}</p>}
                      </div>
                      <Badge tone={r.kind === "spurious" ? "warning" : "info"} withIcon={false}>
                        {KIND_KEY[r.kind] ? t(KIND_KEY[r.kind]) : r.kind}
                      </Badge>
                    </div>
                    <dl className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <dt className="text-xs text-(--muted)">{t("data.colBatch")}</dt>
                        <dd className="break-all font-mono font-semibold text-(--ink)">{r.batch}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-(--muted)">{t("data.colMonth")}</dt>
                        <dd className="text-(--ink)">{r.month}</dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-xs text-(--muted)">{t("data.colSource")}</dt>
                        <dd className="text-(--ink)">{r.authority === "DEMO" ? t("data.demoShort") : r.authority}</dd>
                      </div>
                    </dl>
                    {link ? (
                      <a className="inline-flex min-h-11 items-center gap-1.5 font-semibold link" href={link} target="_blank" rel="noreferrer">
                        <span>{t("data.viewSource")}</span>
                        <IconExternalLink size={16} />
                      </a>
                    ) : (
                      <span className="text-sm text-(--muted)">{t("data.noLink")}</span>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Tablet/desktop table view */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <caption className="sr-only">{t("data.tableCaption")}</caption>
                <thead>
                  <tr className="border-b-2 border-(--line)">
                    <th scope="col" className="p-2.5 font-semibold">{t("data.colProduct")}</th>
                    <th scope="col" className="p-2.5 font-semibold">{t("data.colBatch")}</th>
                    <th scope="col" className="p-2.5 font-semibold">{t("data.colType")}</th>
                    <th scope="col" className="p-2.5 font-semibold">{t("data.colMonth")}</th>
                    <th scope="col" className="p-2.5 font-semibold">{t("data.colSource")}</th>
                    <th scope="col" className="p-2.5 font-semibold">{t("data.colOfficial")}</th>
                  </tr>
                </thead>
                <tbody>
                  {res.rows.map((r, i) => {
                    const link = safeOfficialUrl(r.source);
                    return (
                      <tr key={i} className="border-b border-(--line) align-top">
                        <td className="p-2.5">
                          <span className="font-medium text-(--ink)">{r.product}</span>
                          {r.manufacturer && <span className="block text-(--muted)">{r.manufacturer}</span>}
                        </td>
                        <td className="break-all p-2.5 font-mono text-sm">{r.batch}</td>
                        <td className="p-2.5">
                          <Badge tone={r.kind === "spurious" ? "warning" : "info"} withIcon={false}>
                            {KIND_KEY[r.kind] ? t(KIND_KEY[r.kind]) : r.kind}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap p-2.5">{r.month}</td>
                        <td className="p-2.5">{r.authority === "DEMO" ? t("data.demoShort") : r.authority}</td>
                        <td className="p-2.5">
                          {link ? (
                            <a className="inline-flex min-h-11 items-center gap-1 link" href={link} target="_blank" rel="noreferrer">
                              <span>{t("data.viewSource")}</span>
                              <IconExternalLink size={14} />
                            </a>
                          ) : (
                            <span className="text-(--muted)">{t("data.noLink")}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {res && res.total > res.pageSize && (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button variant="secondary" disabled={busy || page <= 1} onClick={() => go(page - 1)}>
              {t("data.prev")}
            </Button>
            <span className="text-sm text-(--muted)">{t("data.pageOf", { page, pages: maxPage })}</span>
            <Button variant="secondary" disabled={busy || page >= maxPage} onClick={() => go(page + 1)}>
              {t("data.next")}
            </Button>
          </div>
        )}
      </Card>
    </section>
  );
}
