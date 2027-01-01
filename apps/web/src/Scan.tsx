import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { apiUrl } from "./api";
import { Badge } from "./components/Badge";
import { Banner } from "./components/Banner";
import { Button } from "./components/Button";
import { Card } from "./components/Card";
import { CodeComparison } from "./components/CodeComparison";
import { Field, Input } from "./components/Field";
import {
  IconAlertTriangle,
  IconCamera,
  IconCheck,
  IconChevronDown,
  IconClock,
  IconExternalLink,
  IconLock,
  IconPhone,
  IconRefresh,
  IconRotateCw,
  IconShare2,
  IconShieldInfo,
  IconShieldOff,
  IconSparkles,
  IconStethoscope,
  IconUpload,
  IconX,
} from "./components/Icons";
import { PackDiagram } from "./components/PackDiagram";
import { SpeakButton } from "./components/SpeakButton";
import { Spinner } from "./components/Spinner";
import { HELP_OPTIONS } from "./helpOptions";
import { useI18n } from "./i18n/context";
import type { MessageKey } from "./i18n/types";
import { inspect } from "./photoCheck";
import {
  compareReadAndCode,
  computeHeadlineVerdict,
  formatDurationSeconds,
  formatElapsedSeconds,
  getCheckingStageKey,
  getNotCheckedItems,
  getVerdictPresentation,
  sortFindings,
  splitAdviceLines,
  type Finding,
} from "./scanView";
import { LookupBadge, LookupDetails } from "./components/LookupInfo";
import { modeQuery, readLookup, type Lookup } from "./lookupView";
import { buildSummary } from "./summary";

// Lazy-load LiveScan so jsqr (~56 kB gzipped) stays out of the initial JS bundle.
const LiveScan = lazy(() => import("./LiveScan").then((m) => ({ default: m.LiveScan })));

type ScanRecord = {
  url?: string;
  lookup?: Lookup | null;
  readMs?: number;
  totalMs?: number;
  checkedAt?: string;
  reading?: { confidence?: { batch?: number; expiry?: number } } | null;
  fromCode?: { gtin: string | null; batch: string | null; expiry: string | null } | null;
  codes: string[];
  read: { batch: string | null; expiry: string | null };
  ocrText: string;
  result: { verdict: string; findings: Finding[]; advice: string };
};

type Help = {
  meaning: string[];
  issues: { category: string; text: string }[];
  advice: string[];
  questions: string[];
  escalate: boolean;
  urgent_medical: boolean;
  ai: boolean;
  answeredBy?: "ollama" | "claude" | null;
};

type PendingPhoto = { file: File; url: string; hints: string[]; add: boolean };

const GOOD_EXAMPLES: [string, MessageKey, MessageKey][] = [
  ["good-1", "guide.good1Alt", "guide.good1Cap"],
  ["good-2", "guide.good2Alt", "guide.good2Cap"],
];

const BAD_EXAMPLES: [string, MessageKey, MessageKey][] = [
  ["bad-blurry", "guide.bad1Alt", "guide.bad1Cap"],
  ["bad-dark", "guide.bad2Alt", "guide.bad2Cap"],
  ["bad-glare", "guide.bad3Alt", "guide.bad3Cap"],
  ["bad-cropped", "guide.bad4Alt", "guide.bad4Cap"],
  ["bad-tiny", "guide.bad5Alt", "guide.bad5Cap"],
  ["bad-angled", "guide.bad6Alt", "guide.bad6Cap"],
  ["bad-tablets", "guide.bad7Alt", "guide.bad7Cap"],
];

const CATEGORY_KEY: Record<string, MessageKey> = {
  expiry: "ai.cat.expiry",
  batch_or_code_mismatch: "ai.cat.batch_or_code_mismatch",
  alert_list_match: "ai.cat.alert_list_match",
  unreadable_photo: "ai.cat.unreadable_photo",
  packaging_concern: "ai.cat.packaging_concern",
  possible_counterfeit_signs: "ai.cat.possible_counterfeit_signs",
  other: "ai.cat.other",
};

const HELP_TITLE_KEYS: MessageKey[] = ["help.opt1.title", "help.opt2.title", "help.opt3.title", "help.opt4.title"];
const HELP_TEXT_KEYS: MessageKey[] = ["help.opt1.text", "help.opt2.text", "help.opt3.text", "help.opt4.text"];

/** Resizes and re-encodes in the browser: smaller upload, and photo metadata such as location is dropped. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), {
    width: Math.round(bitmap.width * scale),
    height: Math.round(bitmap.height * scale),
  });
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error())), "image/jpeg", 0.9));
}

/** Rotates an image 90 degrees clockwise client-side so sideways photos scan better. */
async function rotateClockwise(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const canvas = Object.assign(document.createElement("canvas"), {
    width: bitmap.height,
    height: bitmap.width,
  });
  const ctx = canvas.getContext("2d")!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  const blob = await new Promise<Blob>((ok, fail) =>
    canvas.toBlob((b) => (b ? ok(b) : fail(new Error())), "image/jpeg", 0.92),
  );
  return new File([blob], file.name || "rotated.jpg", { type: "image/jpeg" });
}

function StepBar({ step }: { step: 0 | 1 | 2 | 3 }) {
  const { t } = useI18n();
  const labels: MessageKey[] = ["scan.step.choose", "scan.step.preview", "scan.step.checking", "scan.step.result"];
  return (
    <nav aria-label={t("scan.stepsLabel")} className="border-y border-(--line) py-1">
      <ol className="grid grid-cols-4 gap-1">
        {labels.map((key, idx) => {
          const done = idx < step;
          const active = idx === step;
          return (
            <li
              key={key}
              aria-current={active ? "step" : undefined}
              className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-center sm:flex-row sm:gap-2 ${
                active
                  ? "text-(--accent) font-bold"
                  : done
                    ? "text-(--ink) font-medium"
                    : "text-(--muted)"
              }`}
            >
              {active && (
                <span aria-hidden="true" className="absolute inset-x-1 bottom-[-5px] h-[3px] bg-(--accent)" />
              )}
              <span className="font-mono text-xs font-bold tracking-wider">
                {done ? <IconCheck size={14} className="inline text-(--accent)" /> : `0${idx + 1}`}
              </span>
              <span className="text-xs leading-tight sm:text-sm">{t(key)}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Scan({ token }: { token: string }) {
  const { t } = useI18n();
  // "Offline check only" is remembered on this device. It asks the server to contact no other website.
  const [offlineOnly, setOfflineOnly] = useState(() => {
    try { return window.localStorage.getItem("mediguard-offline-only") === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { window.localStorage.setItem("mediguard-offline-only", offlineOnly ? "1" : "0"); } catch { /* storage may be blocked */ }
  }, [offlineOnly]);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [checking, setChecking] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [askingAi, setAskingAi] = useState(false);
  const [aiError, setAiError] = useState("");
  const [shareMsg, setShareMsg] = useState("");
  const [copyMsg, setCopyMsg] = useState("");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [help, setHelp] = useState<Help | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [, setRound] = useState(1);
  const [live, setLive] = useState(false);
  const [pending, setPending] = useState<PendingPhoto | null>(null);
  const [guideTab, setGuideTab] = useState<"good" | "bad">("good");
  const [showStickyVerdict, setShowStickyVerdict] = useState(false);

  const auth = { authorization: `Bearer ${token}` };
  const scansRef = useRef<ScanRecord[]>([]);
  const pendingRef = useRef<PendingPhoto | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultHeadingRef = useRef<HTMLDivElement>(null);
  const verdictBannerRef = useRef<HTMLDivElement>(null);

  scansRef.current = scans;
  pendingRef.current = pending;

  // Release object URLs when leaving the screen.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      scansRef.current.forEach((s) => s.url && URL.revokeObjectURL(s.url));
      if (pendingRef.current?.url) URL.revokeObjectURL(pendingRef.current.url);
    };
  }, []);

  // Track elapsed seconds calmly while checking.
  useEffect(() => {
    if (!checking) return;
    const start = Date.now();
    setElapsedMs(0);
    const id = window.setInterval(() => setElapsedMs(Date.now() - start), 500);
    return () => window.clearInterval(id);
  }, [checking]);

  // Show compact sticky verdict bar when user scrolls past main verdict banner.
  useEffect(() => {
    const el = verdictBannerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShowStickyVerdict(false);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyVerdict(!entry.isIntersecting),
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [scans.length, checking]);

  async function choose(file: File | undefined, add: boolean) {
    if (!file) return;
    setErrorMsg("");
    setStatusMsg("");
    setShareMsg("");
    setCopyMsg("");
    if (pendingRef.current?.url && !scansRef.current.some((s) => s.url === pendingRef.current!.url)) {
      URL.revokeObjectURL(pendingRef.current.url);
    }
    const url = URL.createObjectURL(file);
    const hints = await inspect(file).catch(() => []);
    setPending({ file, url, hints, add });
  }

  async function handleRotate() {
    if (!pending || rotating) return;
    setRotating(true);
    try {
      const rotated = await rotateClockwise(pending.file);
      const url = URL.createObjectURL(rotated);
      const hints = await inspect(rotated).catch(() => []);
      URL.revokeObjectURL(pending.url);
      setPending({ ...pending, file: rotated, url, hints });
    } catch {
      /* keep original if rotate fails */
    } finally {
      setRotating(false);
    }
  }

  function discardPending() {
    if (pending) URL.revokeObjectURL(pending.url);
    setPending(null);
  }

  function cancelCheck() {
    abortRef.current?.abort();
    abortRef.current = null;
    setChecking(false);
    setErrorMsg("");
    setStatusMsg(t("checking.cancelled"));
  }

  async function runScan(target: PendingPhoto) {
    const controller = new AbortController();
    abortRef.current = controller;
    setErrorMsg("");
    setStatusMsg("");
    setShareMsg("");
    setCopyMsg("");
    setChecking(true);

    try {
      const started = performance.now();
      const blob = await shrink(target.file);
      if (controller.signal.aborted) return;
      const r = await fetch(apiUrl(modeQuery(offlineOnly)), {
        method: "POST",
        headers: auth,
        body: blob,
        signal: controller.signal,
      });
      if (!r.ok) {
        const msg =
          r.status === 422
            ? t("scan.err422")
            : r.status === 429
              ? t("scan.err429")
              : r.status === 503
                ? t("scan.err503")
                : t("scan.errGeneric");
        throw new Error(msg);
      }
      const data = (await r.json()) as ScanRecord;
      if (controller.signal.aborted) return;

      const scan: ScanRecord = {
        ...data,
        url: target.url,
        totalMs: Math.round(performance.now() - started),
        checkedAt: new Date().toLocaleString("en-IN"),
      };
      if (!target.add) scansRef.current.forEach((s) => s.url && URL.revokeObjectURL(s.url));
      setScans(target.add ? [...scansRef.current, scan].slice(-3) : [scan]);
      if (!target.add) {
        setHelp(null);
        setAnswers([]);
        setRound(1);
        setAiError("");
      }
      setPending(null);
      queueMicrotask(() => resultHeadingRef.current?.focus());
    } catch (e) {
      if ((e as DOMException)?.name === "AbortError") return;
      setErrorMsg((e as Error).message || t("scan.errGeneric"));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setChecking(false);
    }
  }

  async function ask(nextRound: number, given: { q: string; a: string }[]) {
    setAskingAi(true);
    setAiError("");
    try {
      const body = {
        round: nextRound,
        answers: given,
        // an offline check must stay offline: the server then skips any AI on another computer
        offline: offlineOnly || scans.some((s) => readLookup(s.lookup)?.mode === "offline"),
        scans: scans.map((s) => ({
          verdict: s.result.verdict,
          findings: s.result.findings,
          batch: s.read.batch,
          expiry: s.read.expiry,
          ocrText: s.ocrText,
          codes: s.codes,
        })),
      };
      const r = await fetch(apiUrl("/assist"), {
        method: "POST",
        headers: { ...auth, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        if (r.status === 429) throw new Error(t("ai.err429"));
        if (r.status === 503) {
          const payload = (await r.json().catch(() => ({}))) as { error?: string };
          throw new Error(payload.error === "busy" ? t("ai.errBusy") : t("ai.errNotSetUp"));
        }
        throw new Error(t("ai.errGeneric"));
      }
      const h = (await r.json()) as Help;
      setHelp(h);
      setRound(nextRound);
      setAnswers(h.questions.map(() => ""));
    } catch (e) {
      setAiError((e as Error).message || t("ai.errFallback"));
    } finally {
      setAskingAi(false);
    }
  }

  async function copySummary(summary: string) {
    try {
      await navigator.clipboard.writeText(summary);
      setCopyMsg(t("result.shareCopied"));
    } catch {
      setCopyMsg(t("result.shareFailed"));
    }
  }

  async function shareSummary(summary: string) {
    try {
      if (navigator.share) {
        await navigator.share({ title: "MediGuard check summary", text: summary });
        setShareMsg("");
        setCopyMsg("");
      } else {
        await navigator.clipboard.writeText(summary);
        setShareMsg(t("result.shareCopied"));
      }
    } catch (e) {
      if ((e as DOMException)?.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(summary);
        setShareMsg(t("result.shareCopied"));
      } catch {
        setShareMsg(t("result.shareFailed"));
      }
    }
  }

  function resetAll() {
    abortRef.current?.abort();
    scansRef.current.forEach((s) => s.url && URL.revokeObjectURL(s.url));
    if (pendingRef.current?.url) URL.revokeObjectURL(pendingRef.current.url);
    setScans([]);
    setPending(null);
    setHelp(null);
    setAnswers([]);
    setRound(1);
    setErrorMsg("");
    setStatusMsg("");
    setAiError("");
    setShareMsg("");
    setCopyMsg("");
    setLive(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const last = scans[scans.length - 1];
  const currentStep: 0 | 1 | 2 | 3 = checking ? 2 : pending ? 1 : last ? 3 : 0;
  const headline = last ? computeHeadlineVerdict(scans.map((s) => s.result.verdict), help?.escalate) : undefined;
  const presentation = headline ? getVerdictPresentation(headline) : undefined;
  const adviceLines = last ? splitAdviceLines(last.result.advice) : [];
  const notCheckedItems = last ? getNotCheckedItems(scans) : [];
  const busy = checking || askingAi || rotating;
  const summaryText = presentation ? buildSummary(scans, t(presentation.titleKey), help && (help.ai || help.urgent_medical) ? help : null, t) : "";

  const listenText =
    presentation && last ? `${t(presentation.titleKey)}. ${t("result.whatToDoTitle")}. ${last.result.advice}` : "";

  const stickyTone =
    presentation?.tone === "warning"
      ? "border-(--warn-line) bg-(--warn-bg) text-(--warn)"
      : presentation?.tone === "caution"
        ? "border-(--caution-line) bg-(--caution-bg) text-(--caution)"
        : "border-(--line-strong) bg-(--panel-2) text-(--ink)";

  return (
    <section className="space-y-5 pb-6">
      {/* Compact sticky verdict bar on scroll so warnings stay visible */}
      {last && presentation && !checking && showStickyVerdict && (
        <div
          aria-hidden="true"
          className={`fixed inset-x-0 top-0 z-30 border-b-2 px-4 py-2 shadow-sm backdrop-blur ${stickyTone}`}
        >
          <div className="mx-auto flex max-w-5xl items-center gap-2 text-sm font-bold">
            {presentation.tone === "warning" ? (
              <IconAlertTriangle size={18} />
            ) : (
              <IconShieldInfo size={18} />
            )}
            <span className="truncate">{t(presentation.titleKey)}</span>
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <h1>{t("scan.title")}</h1>
        <p className="text-(--muted)">{t("scan.subtitle")}</p>
      </div>

      <StepBar step={currentStep} />

      {errorMsg && (
        <Banner tone="danger" role="alert" title={errorMsg}>
          {pending && (
            <div className="mt-2 flex flex-wrap gap-3">
              <Button variant="secondary" onClick={() => runScan(pending)}>
                <IconRefresh size={18} />
                <span>{t("preview.submit")}</span>
              </Button>
              <Button variant="ghost" onClick={discardPending}>
                {t("preview.replace")}
              </Button>
            </div>
          )}
        </Banner>
      )}

      {statusMsg && !checking && (
        <Banner tone="info" role="status">
          {statusMsg}
        </Banner>
      )}

      {/* Step 1: Choose how to check */}
      {!checking && !pending && !last && (
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">{t("scan.choosePrompt")}</h2>
          <div className="flex min-h-11 items-start gap-3 rounded-xl border border-(--line) bg-(--panel-2)/40 p-3">
            <input id="offline-only" type="checkbox" className="mt-1 size-5" checked={offlineOnly} aria-describedby="offline-only-hint"
              onChange={(e) => setOfflineOnly(e.target.checked)} />
            <div>
              <label htmlFor="offline-only" className="font-medium">{t("lookup.offlineOption")}</label>
              <p id="offline-only-hint" className="text-sm text-(--muted)">{t("lookup.offlineHint")}</p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Button
              size="lg"
              fullWidth
              disabled={busy}
              onClick={() => setLive((v) => !v)}
              className="h-auto flex-col items-start gap-1 py-4 text-left"
            >
              <span className="flex items-center gap-2 font-semibold">
                <IconCamera size={22} />
                <span>{live ? t("scan.liveClose") : t("scan.liveButton")}</span>
              </span>
              <span className="text-sm font-normal opacity-90">{t("scan.liveHint")}</span>
            </Button>

            {/* Tactile paper dropzone with accessible sr-only input */}
            <label
              htmlFor="scan-photo-input"
              className="flex min-h-24 cursor-pointer flex-col items-start justify-center gap-1 rounded-md border-[1.5px] border-dashed border-(--line-strong) bg-(--panel-2)/50 p-4 transition-colors hover:border-(--accent) hover:bg-(--panel-2) focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--accent)"
            >
              <span className="flex items-center gap-2 font-semibold text-(--ink)">
                <IconUpload size={22} className="text-(--accent)" />
                <span>{t("scan.dropzoneTitle")}</span>
              </span>
              <span className="text-sm text-(--muted)">{t("scan.dropzoneHint")}</span>
              <input
                ref={fileInputRef}
                id="scan-photo-input"
                className="sr-only"
                type="file"
                accept="image/*"
                capture="environment"
                disabled={busy}
                aria-label={t("scan.photoLabel")}
                onChange={(e) => {
                  choose(e.target.files?.[0], false);
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          <p className="flex items-center gap-2 text-sm text-(--muted)">
            <IconLock size={16} />
            <span>{t("footer.photosNotSaved")}</span>
          </p>
        </Card>
      )}

      {/* Illustrated SVG guide: where to find batch, expiry & QR */}
      {!checking && !pending && !last && <PackDiagram />}

      {live && !checking && (
        <Suspense
          fallback={
            <Card className="flex items-center gap-3">
              <Spinner />
              <span>{t("live.starting")}</span>
            </Card>
          }
        >
          <LiveScan
            onClose={() => setLive(false)}
            onCapture={(f) => {
              setLive(false);
              choose(f, false);
            }}
            onFallbackPhoto={() => {
              setLive(false);
              fileInputRef.current?.click();
            }}
          />
        </Suspense>
      )}

      {/* Step 2: Preview with hints and Rotate 90° */}
      {pending && !checking && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t("preview.title")}</h2>
            <Button variant="secondary" disabled={busy} onClick={handleRotate}>
              <IconRotateCw size={18} />
              <span>{rotating ? t("preview.rotating") : t("preview.rotate")}</span>
            </Button>
          </div>

          <div className="overflow-hidden rounded-xl border border-(--line) bg-(--panel-2)">
            <img
              src={pending.url}
              alt={t("preview.alt")}
              className="mx-auto max-h-80 w-full object-contain"
            />
          </div>

          {pending.hints.length > 0 ? (
            <Banner tone="warning" role="status" title={t("preview.hintsTitle")}>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {pending.hints.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-(--muted)">{t("preview.hintsNote")}</p>
            </Banner>
          ) : (
            <Banner tone="info" role="status" title={t("preview.noHintsTitle")}>
              <p className="text-sm text-(--muted)">{t("preview.noHintsNote")}</p>
            </Banner>
          )}

          <div className="sticky bottom-16 -mx-4 -mb-4 flex flex-col gap-2 rounded-b-2xl border-t border-(--line) bg-(--panel)/95 p-4 backdrop-blur sm:static sm:m-0 sm:flex-row sm:border-0 sm:bg-transparent sm:p-0 md:bottom-0">
            <Button size="lg" fullWidth className="sm:w-auto" disabled={busy} onClick={() => runScan(pending)}>
              <IconCheck size={20} />
              <span>{t("preview.submit")}</span>
            </Button>
            <Button variant="secondary" size="lg" fullWidth className="sm:w-auto" disabled={busy} onClick={discardPending}>
              {t("preview.replace")}
            </Button>
          </div>
        </Card>
      )}

      {/* Step 3: Calm checking state with staged status, elapsed seconds, and cancel */}
      {checking && (
        <Card className="space-y-4 py-8 text-center" role="status" aria-live="polite">
          <div className="flex justify-center">
            <Spinner />
          </div>
          <div className="mx-auto max-w-md space-y-2">
            <h2 className="text-xl font-semibold">{t("checking.title")}</h2>
            <p className="font-medium text-(--accent)">{t(getCheckingStageKey(elapsedMs))}</p>
            <p className="text-sm text-(--muted)">{t("checking.subtitle")}</p>
          </div>
          <div className="mx-auto max-w-md space-y-2">
            <div className="mg-progress-bar" aria-hidden="true" />
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-(--muted)">
              <IconClock size={16} />
              <span>{t("checking.elapsed", { elapsed: formatElapsedSeconds(elapsedMs) })}</span>
            </p>
          </div>
          <div className="pt-2">
            <Button variant="secondary" onClick={cancelCheck}>
              <IconX size={18} />
              <span>{t("checking.cancel")}</span>
            </Button>
          </div>
        </Card>
      )}

      {/* Step 4: Result screen — the product centerpiece */}
      {last && presentation && !checking && (
        <div className="space-y-4" ref={resultHeadingRef} tabIndex={-1}>
          {help?.urgent_medical && (
            <Banner tone="danger" prominent role="alert" title={help.advice[0]}>
              <a
                href="tel:112"
                className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] border-(--bad-line) bg-(--panel) px-4 font-bold text-(--bad) hover:brightness-95"
              >
                <IconPhone size={18} />
                <span>{t("help.call112")}</span>
              </a>
            </Banner>
          )}

          {/* One clear verdict banner: icon + verbatim words, never color alone */}
          <div ref={verdictBannerRef}>
            <Banner
              tone={presentation.tone}
              prominent
              role="status"
              title={<h2>{t(presentation.titleKey)}</h2>}
            />
          </div>

          {readLookup(last.lookup) && <LookupBadge lookup={readLookup(last.lookup)!} />}

          {/* Quick Listen & Share text-only actions */}
          <div className="flex flex-wrap items-center gap-2">
            <SpeakButton text={listenText} />
            <Button variant="secondary" onClick={() => shareSummary(summaryText)}>
              <IconShare2 size={18} />
              <span>{t("result.share")}</span>
            </Button>
            <span className="text-sm text-(--muted)">{t("result.shareNote")}</span>
          </div>
          {shareMsg && (
            <p role="status" className="text-sm font-medium text-(--accent)">
              {shareMsg}
            </p>
          )}

          {/* Directly under verdict: What to do now in short scannable lines */}
          <Card variant={presentation.tone === "warning" ? "default" : "subtle"} className="space-y-2.5">
            <h2 className="text-lg font-semibold">{t("result.whatToDoTitle")}</h2>
            <ul className="space-y-2 text-base leading-relaxed">
              {adviceLines.map((line, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="mt-0.5 shrink-0 text-(--accent)" aria-hidden="true">
                    {i === 0 ? <IconShieldOff size={18} /> : <IconStethoscope size={18} />}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </Card>

          {/* Explicit "Not checked from this photo" strip */}
          <div className="rounded-md border border-dashed border-(--line-strong) bg-(--panel-2)/55 p-3.5">
            <p className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-(--muted)">
              <IconShieldInfo size={18} className="text-(--muted)" />
              <span>{t("notChecked.title")}</span>
            </p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {notCheckedItems.map((key) => (
                <li key={key}>
                  <Badge tone="neutral" withIcon={false}>
                    {t(key)}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>

          {/* Findings list, warnings first + side-by-side comparison */}
          <Card className="space-y-4">
            <h2 className="text-lg font-semibold">{t("result.findingsTitle")}</h2>
            <div className="space-y-5">
              {scans.map((s, n) => {
                const ordered = sortFindings(s.result.findings);
                const comparison = compareReadAndCode(s.read, s.fromCode);
                return (
                  <div key={n} className={n > 0 ? "space-y-3 border-t border-(--line) pt-4" : "space-y-3"}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                      {s.url && (
                        <img
                          src={s.url}
                          alt={t("result.photoAlt", { n: n + 1 })}
                          className="max-h-36 w-full rounded-xl border border-(--line) bg-(--panel-2) object-contain sm:w-32 sm:shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-2.5">
                        {scans.length > 1 && (
                          <p className="font-semibold text-(--ink)">{t("result.photoHeading", { n: n + 1 })}</p>
                        )}
                        <ul className="space-y-2.5">
                          {ordered.map((f, i) => {
                            const isWarn = f.level === "warning";
                            return (
                              <li
                                key={i}
                                className={`flex flex-col items-start gap-1.5 rounded-[4px] border p-3 sm:flex-row sm:items-start sm:gap-2.5 ${
                                  isWarn
                                    ? "border-l-4 border-(--warn-line) bg-(--warn-bg)"
                                    : "border-(--line) bg-(--panel-2)/50"
                                }`}
                              >
                                <Badge tone={isWarn ? "warning" : "info"} className="shrink-0">
                                  {isWarn ? t("result.badgeWarning") : t("result.badgeInfo")}
                                </Badge>
                                <span className="min-w-0 text-base leading-relaxed text-(--ink)">
                                  {isWarn ? t("result.warningPrefix") : ""}
                                  {f.text}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>

                    {/* Side-by-side Printed vs QR code comparison */}
                    <CodeComparison rows={comparison} />

                    {/* Technical details collapsed */}
                    <details className="rounded-xl border border-(--line) bg-(--panel-2)/40">
                      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 font-medium text-(--accent)">
                        <span>{t("result.detailsSummary", { n: n + 1 })}</span>
                        <IconChevronDown size={18} />
                      </summary>
                      <div className="space-y-2 border-t border-(--line) px-3.5 py-3 text-sm leading-relaxed">
                        <p className="text-(--muted)">
                          {t("result.timings", {
                            total: formatDurationSeconds(s.totalMs),
                            read: formatDurationSeconds(s.readMs),
                          })}
                        </p>
                        {readLookup(s.lookup) && <LookupDetails lookup={readLookup(s.lookup)!} />}
                        <p>
                          {t("result.printedText", {
                            batch: s.read.batch ?? t("result.notFound"),
                            expiry: s.read.expiry ?? t("result.notFound"),
                          })}
                        </p>
                        <p>
                          {s.fromCode
                            ? t("result.codeParsed", {
                                batch: s.fromCode.batch ?? t("result.none"),
                                expiry: s.fromCode.expiry ?? t("result.none"),
                              })
                            : s.codes[0]
                              ? t("result.codeUnknown")
                              : t("result.codeNone")}
                        </p>
                        <div className="space-y-1">
                          <p className="font-semibold text-(--muted)">{t("result.rawTextLabel")}</p>
                          <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-(--line) bg-(--panel) p-2.5 text-sm">
                            {s.ocrText || t("result.noText")}
                          </pre>
                        </div>
                      </div>
                    </details>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Help panel: easy to find, dashed prescription-slip style */}
          <details
            open={presentation.helpOpenByDefault}
            className={`rounded-md border-[1.5px] border-dashed bg-(--panel) ${
              presentation.helpOpenByDefault ? "border-(--warn-line)" : "border-(--line-strong)"
            }`}
          >
            <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-4 py-3 font-semibold text-(--ink)">
              <span className="flex items-center gap-2.5">
                <IconStethoscope size={20} className="text-(--accent)" />
                <span>{t("help.summary")}</span>
              </span>
              <IconChevronDown size={20} />
            </summary>
            <div className="space-y-3 border-t border-(--line) p-4">
              <ul className="space-y-3">
                {HELP_OPTIONS.map((o, idx) => (
                  <li
                    key={o.title}
                    className={`rounded-xl border p-3.5 ${
                      o.urgent ? "border-(--bad-line) bg-(--bad-bg)" : "border-(--line) bg-(--panel-2)/40"
                    }`}
                  >
                    <strong className={`flex items-center gap-2 text-base ${o.urgent ? "text-(--bad)" : "text-(--ink)"}`}>
                      {o.urgent && <IconPhone size={18} />}
                      <span>{t(HELP_TITLE_KEYS[idx])}</span>
                    </strong>
                    <p className="mt-1 text-base text-(--muted)">{t(HELP_TEXT_KEYS[idx])}</p>
                    {o.urgent && (
                      <a
                        href="tel:112"
                        className="mt-2.5 inline-flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] border-(--bad-line) bg-(--panel) px-4 font-bold text-(--bad) hover:brightness-95"
                      >
                        <IconPhone size={18} />
                        <span>{t("help.call112")}</span>
                      </a>
                    )}
                    {o.link && (
                      <a
                        className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold link"
                        href={o.link.href}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <span>{t("help.opt2.link")}</span>
                        <IconExternalLink size={16} />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-(--muted)">{t("help.externalNote")}</p>
            </div>
          </details>

          {/* Summary to show or send to a pharmacist */}
          <Card className="space-y-3">
            <h2 className="text-lg font-semibold">{t("summary.title")}</h2>
            <textarea
              readOnly
              aria-label={t("summary.title")}
              className="field h-64 w-full font-mono text-sm"
              value={summaryText}
            />
            <Button variant="secondary" onClick={() => copySummary(summaryText)}>
              <span>{t("summary.copy")}</span>
            </Button>
            {copyMsg && <p role="status" className="text-sm font-medium text-(--accent)">{copyMsg}</p>}
          </Card>

          {/* AI helper */}
          <Card className="space-y-3">
            {!help ? (
              <>
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <IconSparkles size={20} className="text-(--accent)" />
                  <span>{t("ai.title")}</span>
                </h2>
                <p className="text-sm text-(--muted)">{t("ai.consent")}</p>
                {aiError && (
                  <Banner tone="warning" role="alert">
                    {aiError}
                  </Banner>
                )}
                <Button size="lg" fullWidth className="sm:w-auto" disabled={busy} onClick={() => ask(1, [])}>
                  {askingAi ? <Spinner /> : <IconSparkles size={20} />}
                  <span>{askingAi ? t("ai.asking") : t("ai.cta")}</span>
                </Button>
              </>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <IconSparkles size={20} className="text-(--accent)" />
                  <h2 className="text-lg font-semibold">
                    {help.ai ? t("ai.title") : t("ai.titleUnavailable")}
                  </h2>
                </div>

                {help.ai && help.answeredBy && (
                  <p className="text-sm text-(--muted)">{t(help.answeredBy === "claude" ? "ai.by.claude" : "ai.by.ollama")}</p>
                )}

                {!help.ai && (
                  <Banner tone="neutral" role="status">
                    {t("ai.disclaimer")}
                  </Banner>
                )}

                {aiError && (
                  <Banner tone="warning" role="alert">
                    {aiError}
                  </Banner>
                )}

                {help.meaning.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="font-semibold">{t("ai.meaningTitle")}</h3>
                    <ul className="list-disc space-y-1 pl-5 text-base">
                      {help.meaning.map((m, k) => (
                        <li key={k}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {help.issues.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-semibold">{t("ai.issuesTitle")}</h3>
                    <ul className="space-y-2">
                      {help.issues.map((item, k) => (
                        <li
                          key={k}
                          className="flex flex-col items-start gap-1.5 rounded-xl border border-(--line) bg-(--panel-2)/50 p-3 sm:flex-row sm:items-center sm:gap-2.5"
                        >
                          <Badge
                            tone={
                              item.category === "expiry" ||
                              item.category === "alert_list_match" ||
                              item.category === "possible_counterfeit_signs"
                                ? "warning"
                                : "info"
                            }
                          >
                            {CATEGORY_KEY[item.category] ? t(CATEGORY_KEY[item.category]) : item.category}
                          </Badge>
                          <span className="text-base">{item.text}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-1.5">
                  <h3 className="font-semibold">{t("ai.adviceTitle")}</h3>
                  <ul className="list-disc space-y-1 pl-5 text-base">
                    {(help.urgent_medical ? help.advice.slice(1) : help.advice).map((a, k) => (
                      <li key={k}>{a}</li>
                    ))}
                  </ul>
                </div>

                {help.questions.length > 0 && (
                  <form
                    className="space-y-3 rounded-xl border border-(--line) bg-(--panel-2)/40 p-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      ask(
                        2,
                        help.questions.map((q, i) => ({ q, a: answers[i] || "No answer" })),
                      );
                    }}
                  >
                    <p className="font-semibold">{t("ai.questionsIntro")}</p>
                    {help.questions.map((q, i) => (
                      <Field key={i} label={q}>
                        {(id) => (
                          <Input
                            id={id}
                            maxLength={300}
                            value={answers[i] ?? ""}
                            onChange={(e) => setAnswers(answers.map((x, j) => (j === i ? e.target.value : x)))}
                          />
                        )}
                      </Field>
                    ))}
                    <Button type="submit" disabled={busy}>
                      {askingAi ? <Spinner /> : null}
                      <span>{askingAi ? t("ai.asking") : t("ai.sendAnswers")}</span>
                    </Button>
                  </form>
                )}

                <p className="text-sm text-(--muted)">{t("ai.disclaimer")}</p>
              </div>
            )}
          </Card>

          {/* Add another photo or start fresh */}
          <Card variant="subtle" className="space-y-3">
            {scans.length < 3 && (
              <Field label={t("scan.addAnotherLabel")} hint={t("scan.addAnotherHint")}>
                {(id, hintId) => (
                  <input
                    id={id}
                    aria-describedby={hintId}
                    className="field !mt-0 cursor-pointer file:mr-3 file:min-h-9 file:cursor-pointer file:rounded-lg file:border-0 file:bg-(--panel) file:px-3 file:py-1 file:text-sm file:font-semibold file:text-(--ink)"
                    type="file"
                    accept="image/*"
                    disabled={busy}
                    onChange={(e) => {
                      choose(e.target.files?.[0], true);
                      e.target.value = "";
                    }}
                  />
                )}
              </Field>
            )}
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={resetAll}>
                <IconRefresh size={18} />
                <span>{t("scan.checkAnother")}</span>
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Compact tabbed & horizontally swipeable photo guide */}
      {!checking && (
        <details open={!last && !pending} className="rounded-md border border-(--line-strong)/70 bg-(--panel)">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-4 py-3 font-medium text-(--accent)">
            <span>{t("guide.summary")}</span>
            <IconChevronDown size={18} />
          </summary>
          <div className="space-y-4 border-t border-(--line) p-4">
            <p className="text-sm text-(--muted)">{t("guide.note")}</p>

            <div className="flex gap-2" role="tablist" aria-label={t("guide.summary")}>
              <button
                type="button"
                role="tab"
                aria-selected={guideTab === "good"}
                onClick={() => setGuideTab("good")}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold cursor-pointer ${
                  guideTab === "good"
                    ? "border-(--caution-line) bg-(--caution-bg) text-(--caution)"
                    : "border-(--line) bg-(--panel-2)/50 text-(--muted)"
                }`}
              >
                <IconCheck size={16} />
                <span>{t("guide.tabGood")}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={guideTab === "bad"}
                onClick={() => setGuideTab("bad")}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold cursor-pointer ${
                  guideTab === "bad"
                    ? "border-(--bad-line) bg-(--bad-bg) text-(--bad)"
                    : "border-(--line) bg-(--panel-2)/50 text-(--muted)"
                }`}
              >
                <IconX size={16} />
                <span>{t("guide.tabBad")}</span>
              </button>
            </div>

            {guideTab === "good" ? (
              <div className="space-y-3" role="tabpanel">
                <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0">
                  {GOOD_EXAMPLES.map(([file, altKey, capKey]) => (
                    <figure
                      key={file}
                      className="w-[80%] shrink-0 snap-start rounded-xl border border-(--line) bg-(--panel-2)/40 p-2 sm:w-auto"
                    >
                      <img src={`/examples/${file}.jpg`} alt={t(altKey)} loading="lazy" className="w-full rounded-lg" />
                      <figcaption className="mt-1.5 text-sm">
                        <strong className="text-(--caution)">{t("guide.goodPrefix")}</strong> {t(capKey)}
                      </figcaption>
                    </figure>
                  ))}
                </div>
                <ul className="list-disc space-y-1 pl-5 text-sm text-(--muted)">
                  <li>{t("guide.goodTip1")}</li>
                  <li>{t("guide.goodTip2")}</li>
                  <li>{t("guide.goodTip3")}</li>
                  <li>{t("guide.goodTip4")}</li>
                </ul>
              </div>
            ) : (
              <div className="space-y-3" role="tabpanel">
                <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
                  {BAD_EXAMPLES.map(([file, altKey, capKey]) => (
                    <figure
                      key={file}
                      className="w-[78%] shrink-0 snap-start rounded-xl border border-(--line) bg-(--panel-2)/40 p-2 sm:w-auto"
                    >
                      <img src={`/examples/${file}.jpg`} alt={t(altKey)} loading="lazy" className="w-full rounded-lg" />
                      <figcaption className="mt-1.5 text-sm">
                        <strong className="text-(--bad)">{t("guide.badPrefix")}</strong> {t(capKey)}
                      </figcaption>
                    </figure>
                  ))}
                </div>
                <ul className="list-disc space-y-1 pl-5 text-sm text-(--muted)">
                  <li>{t("guide.badTip1")}</li>
                  <li>{t("guide.badTip2")}</li>
                  <li>{t("guide.badTip3")}</li>
                  <li>{t("guide.badTip4")}</li>
                </ul>
              </div>
            )}

            <p className="text-sm text-(--muted)">{t("guide.footer")}</p>
          </div>
        </details>
      )}
    </section>
  );
}
