import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { lazy, StrictMode, Suspense, useEffect, useState, type ComponentType, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { Banner } from "./components/Banner";
import { BottomNav } from "./components/BottomNav";
import { Button } from "./components/Button";
import { Card } from "./components/Card";
import { Field, Input, Select } from "./components/Field";
import { IconCamera, IconGlobe, IconLogOut, IconMenu, IconMoon, IconSun, IconType, IconX } from "./components/Icons";
import { OfflineBanner } from "./components/OfflineBanner";
import { Spinner } from "./components/Spinner";
import type { View } from "./Dashboard";
import { LOCALE_OPTIONS, isLocale, type Locale, type MessageKey } from "./i18n";
import { I18nProvider, useI18n } from "./i18n/context";
import { Logo } from "./Logo";
import { Turnstile, turnstileOn } from "./Turnstile";
import "./style.css";

const Landing = lazy(() => import("./Landing").then((m) => ({ default: m.Landing })));
const About = lazy(() => import("./About").then((m) => ({ default: m.About })));
const Dashboard = lazy(() => import("./Dashboard").then((m) => ({ default: m.Dashboard })));
const Scan = lazy(() => import("./Scan").then((m) => ({ default: m.Scan })));
const Data = lazy(() => import("./Data").then((m) => ({ default: m.Data })));
const Consent = lazy(() => import("./Consent").then((m) => ({ default: m.Consent })));
const Account = lazy(() => import("./Account").then((m) => ({ default: m.Account })));
const Projects = lazy(() => import("./Projects").then((m) => ({ default: m.Projects })));
const Search = lazy(() => import("./Search").then((m) => ({ default: m.Search })));

const MOCK_MODE = import.meta.env.DEV && import.meta.env.VITE_MOCK === "1";
const RESEARCH = import.meta.env.VITE_RESEARCH_TOOLS === "1";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const realSupabase = !MOCK_MODE && url && key ? createClient(url, key) : null;

type Mode = "in" | "up" | "reset" | "newpass";

const TITLE_KEY: Record<Mode, MessageKey> = {
  in: "auth.title.in",
  up: "auth.title.up",
  reset: "auth.title.reset",
  newpass: "auth.title.newpass",
};

export function Auth({ mode, setMode, done, client }: { mode: Mode; setMode: (m: Mode) => void; done: () => void; client: SupabaseClient }) {
  const { t } = useI18n();
  const [msg, setMsg] = useState("");
  const [isErr, setIsErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [captcha, setCaptcha] = useState("");
  const [tries, setTries] = useState(0);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email"));
    const password = String(f.get("password"));
    const redirect = window.location.origin;
    const auth = client.auth;
    if (turnstileOn && mode !== "newpass" && !captcha) {
      setIsErr(true);
      setMsg(t("auth.captchaRequired"));
      return;
    }
    const captchaToken = captcha || undefined;
    setBusy(true);
    setMsg("");
    setIsErr(false);
    try {
      const { error } =
        mode === "in"
          ? await auth.signInWithPassword({ email, password, options: { captchaToken } })
          : mode === "up"
            ? await auth.signUp({ email, password, options: { emailRedirectTo: redirect, captchaToken } })
            : mode === "reset"
              ? await auth.resetPasswordForEmail(email, { redirectTo: redirect, captchaToken })
              : await auth.updateUser({ password });
      if (error) {
        setIsErr(true);
        setMsg(error.message);
      } else if (mode === "up") {
        setMsg(t("auth.verifyEmail"));
      } else if (mode === "reset") {
        setMsg(t("auth.resetSent"));
      } else if (mode === "newpass") {
        done();
      }
    } catch {
      setIsErr(true);
      setMsg(t("auth.networkError"));
    } finally {
      setBusy(false);
      setTries((tr) => tr + 1);
    }
  }

  const go = (m: Mode, labelKey: MessageKey) => (
    <Button
      variant="link"
      onClick={() => {
        setMode(m);
        setMsg("");
        setIsErr(false);
      }}
    >
      {t(labelKey)}
    </Button>
  );

  return (
    <form key={mode} onSubmit={submit} className="space-y-4">
      <h2 className="font-display text-2xl font-semibold">{t(TITLE_KEY[mode])}</h2>
      {mode !== "newpass" && (
        <Field label={t("auth.email")}>
          {(id) => <Input id={id} name="email" type="email" autoComplete="email" required />}
        </Field>
      )}
      {mode !== "reset" && (
        <Field label={t("auth.password")} hint={mode === "in" ? undefined : t("auth.passwordHint")}>
          {(id, hintId) => (
            <Input
              id={id}
              aria-describedby={hintId}
              name="password"
              type="password"
              required
              minLength={mode === "in" ? undefined : 10}
              autoComplete={mode === "in" ? "current-password" : "new-password"}
            />
          )}
        </Field>
      )}
      {mode !== "newpass" && <Turnstile onToken={setCaptcha} resetKey={tries} />}
      <Button type="submit" size="lg" fullWidth disabled={busy}>
        {busy ? <Spinner /> : null}
        <span>{t(TITLE_KEY[mode])}</span>
      </Button>
      {msg && (
        <Banner tone={isErr ? "danger" : "info"} role={isErr ? "alert" : "status"}>
          {msg}
        </Banner>
      )}
      {mode !== "newpass" && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {mode !== "in" && go("in", "auth.title.in")}
          {mode !== "up" && go("up", "auth.title.up")}
          {mode === "in" && go("reset", "auth.forgot")}
        </div>
      )}
    </form>
  );
}

const NAV: [View, MessageKey][] = (
  [
    ["dashboard", "nav.dashboard"],
    ["check", "nav.check"],
    ["data", "nav.data"],
    ["research", "nav.research"],
    ["about", "nav.about"],
    ["account", "nav.account"],
  ] as [View, MessageKey][]
).filter(([v]) => RESEARCH || v !== "research");

function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className={compact ? "space-y-1" : "relative flex items-center"}>
      <label htmlFor={compact ? "lang-select-mobile" : "lang-select"} className={compact ? "flex items-center gap-2 text-sm font-medium text-(--muted)" : "sr-only"}>
        {compact && <IconGlobe size={16} />}
        <span>{t("lang.label")}</span>
      </label>
      {compact ? (
        <Select
          id="lang-select-mobile"
          value={locale}
          onChange={(e) => {
            if (isLocale(e.target.value)) setLocale(e.target.value as Locale);
          }}
        >
          {LOCALE_OPTIONS.map((opt) => (
            <option key={opt.code} value={opt.code} disabled={!opt.reviewed}>
              {t(opt.labelKey)}
            </option>
          ))}
        </Select>
      ) : (
        <>
          <select
            id="lang-select"
            value={locale}
            onChange={(e) => {
              if (isLocale(e.target.value)) setLocale(e.target.value as Locale);
            }}
            className="h-11 bg-transparent px-3 text-sm font-semibold text-(--ink) hover:bg-(--panel-2) cursor-pointer transition-colors"
          >
            {LOCALE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code} disabled={!opt.reviewed}>
                {t(opt.labelKey)}
              </option>
            ))}
          </select>
        </>
      )}
    </div>
  );
}

function ScreenFallback() {
  const { t } = useI18n();
  return (
    <Card className="flex items-center justify-center gap-3 py-10" role="status">
      <Spinner />
      <span className="text-(--muted)">{t("shell.loadingScreen")}</span>
    </Card>
  );
}

function AppInner({
  supabase,
  initialView,
  MockBar,
}: {
  supabase: SupabaseClient | null;
  initialView: View;
  MockBar: ComponentType<{ onChange?: () => void }> | null;
}) {
  const { t } = useI18n();
  const [session, setSession] = useState<Session | null>(null);
  const [mode, setMode] = useState<Mode>("in");
  const [view, setView] = useState<View>(initialView);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dataTick, setDataTick] = useState(0);
  const [dark, setDark] = useState(() => {
    try {
      const saved = window.localStorage.getItem("mediguard-theme");
      if (saved === "dark" || saved === "light") return saved === "dark";
    } catch {
      /* ignore */
    }
    return matchMedia("(prefers-color-scheme: dark)").matches;
  });
  const [largeText, setLargeText] = useState(() => {
    try {
      return window.localStorage.getItem("mediguard-text-scale") === "large";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try {
      window.localStorage.setItem("mediguard-theme", dark ? "dark" : "light");
    } catch {
      /* ignore */
    }
  }, [dark]);

  useEffect(() => {
    document.documentElement.dataset.textScale = largeText ? "large" : "normal";
    try {
      window.localStorage.setItem("mediguard-text-scale", largeText ? "large" : "normal");
    } catch {
      /* ignore */
    }
  }, [largeText]);

  useEffect(() => {
    if (!supabase) return;
    return supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "PASSWORD_RECOVERY") setMode("newpass");
      if (event === "SIGNED_OUT") {
        setView("dashboard");
        setMenuOpen(false);
      }
    }).data.subscription.unsubscribe;
  }, [supabase]);

  const navigate = (next: View) => {
    setView(next);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const signedIn = Boolean(session) && mode !== "newpass";
  const token = session?.access_token ?? "";
  const onConsent = window.location.pathname === "/oauth/consent";

  return (
    <div className={`flex min-h-screen flex-col ${signedIn ? "pb-24 md:pb-0" : ""}`}>
      <a href="#main-content" className="skip-link">
        {t("app.skipToContent")}
      </a>

      <header className="mg-masthead mb-7">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            {/* Wordmark + tagline */}
            <button
              type="button"
              className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-md pr-2 text-left cursor-pointer"
              onClick={() => navigate("dashboard")}
            >
              <Logo size={36} />
              <span className="flex flex-col leading-none">
                <strong className="font-display text-2xl font-bold tracking-tight text-(--ink)">
                  {t("app.name")}
                </strong>
                <span className="mt-0.5 hidden font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-(--accent) sm:block">
                  {t("app.tagline")}
                </span>
              </span>
            </button>

            {/* Editorial desktop navigation with tactile dividers & active bookmark underline */}
            {signedIn && (
              <nav aria-label={t("nav.label")} className="hidden items-center gap-0.5 md:flex">
                {NAV.map(([v, labelKey], idx) => {
                  const active = view === v;
                  const isCheck = v === "check";
                  return (
                    <div key={v} className="flex items-center">
                      {idx > 0 && (
                        <span aria-hidden="true" className="mx-1 h-4 w-px bg-(--line)" />
                      )}
                      <button
                        type="button"
                        aria-current={active ? "page" : undefined}
                        onClick={() => navigate(v)}
                        className={`relative inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                          active
                            ? "bg-(--panel-2) text-(--accent)"
                            : isCheck
                              ? "text-(--accent) hover:bg-(--panel-2)"
                              : "text-(--ink) hover:bg-(--panel-2)"
                        }`}
                      >
                        {isCheck && <IconCamera size={15} />}
                        <span>{t(labelKey)}</span>
                        {active && (
                          <span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-[3px] bg-(--accent)" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </nav>
            )}

            {/* Grouped tactile tool rail */}
            <div className="flex shrink-0 items-center gap-2">
              <div className="mg-tool-rail">
                <div className="hidden sm:flex items-center">
                  <LanguageSwitcher />
                </div>
                <div className="hidden sm:flex items-center">
                  <button
                    type="button"
                    aria-pressed={largeText}
                    aria-label={largeText ? t("textSize.large") : t("textSize.normal")}
                    title={largeText ? t("textSize.large") : t("textSize.normal")}
                    onClick={() => setLargeText((v) => !v)}
                    className="inline-flex h-11 w-11 items-center justify-center font-display text-base font-bold text-(--ink) hover:bg-(--panel-2) cursor-pointer transition-colors"
                  >
                    {largeText ? t("textSize.shortLarge") : t("textSize.shortNormal")}
                  </button>
                </div>
                <button
                  type="button"
                  aria-label={dark ? t("theme.toLight") : t("theme.toDark")}
                  title={dark ? t("theme.toLight") : t("theme.toDark")}
                  onClick={() => setDark((d) => !d)}
                  className="inline-flex h-11 w-11 items-center justify-center text-(--ink) hover:bg-(--panel-2) cursor-pointer transition-colors"
                >
                  {dark ? <IconSun size={19} /> : <IconMoon size={19} />}
                </button>
                {session && (
                  <div className="hidden sm:flex items-center">
                    <button
                      type="button"
                      aria-label={t("auth.signOut")}
                      title={t("auth.signOut")}
                      onClick={() => supabase!.auth.signOut()}
                      className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap px-3 text-sm font-semibold text-(--ink) hover:bg-(--panel-2) cursor-pointer transition-colors"
                    >
                      <IconLogOut size={17} />
                      <span className="hidden lg:inline">{t("auth.signOut")}</span>
                    </button>
                  </div>
                )}
              </div>

              {signedIn && (
                <Button
                  variant="secondary"
                  aria-expanded={menuOpen}
                  aria-controls="mobile-nav"
                  aria-label={menuOpen ? t("nav.menuClose") : t("nav.menuOpen")}
                  onClick={() => setMenuOpen((o) => !o)}
                  className="w-11 !px-0 md:hidden"
                >
                  {menuOpen ? <IconX size={20} /> : <IconMenu size={20} />}
                </Button>
              )}
            </div>
          </div>

          {signedIn && menuOpen && (
            <nav
              id="mobile-nav"
              aria-label={t("nav.label")}
              className="mt-3 space-y-2 rounded-md border-[1.5px] border-(--line-strong) bg-(--bg) p-3 md:hidden"
            >
              <ul className="space-y-1">
                {NAV.map(([v, labelKey]) => {
                  const active = view === v;
                  return (
                    <li key={v}>
                      <button
                        type="button"
                        aria-current={active ? "page" : undefined}
                        onClick={() => navigate(v)}
                        className={`flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-base font-semibold cursor-pointer ${
                          active ? "border-l-4 border-(--accent) bg-(--panel) text-(--accent)" : "text-(--ink) hover:bg-(--panel-2)"
                        }`}
                      >
                        {v === "check" && <IconCamera size={18} />}
                        <span>{t(labelKey)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="space-y-2 border-t border-(--line) pt-3">
                <Button
                  variant="secondary"
                  fullWidth
                  aria-pressed={largeText}
                  onClick={() => setLargeText((v) => !v)}
                >
                  <IconType size={18} />
                  <span>{largeText ? t("textSize.large") : t("textSize.normal")}</span>
                </Button>
                <LanguageSwitcher compact />
                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => {
                    setMenuOpen(false);
                    supabase!.auth.signOut();
                  }}
                >
                  <IconLogOut size={18} />
                  <span>{t("auth.signOut")}</span>
                </Button>
              </div>
            </nav>
          )}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 sm:px-6">
        <OfflineBanner />

        <main id="main-content" className="flex-1">
        <Suspense fallback={<ScreenFallback />}>
          {!supabase ? (
            <Banner tone="danger" role="alert" title={t("shell.notConfigured")} />
          ) : onConsent ? (
            signedIn ? (
              <Consent supabase={supabase} />
            ) : (
              <Card className="mx-auto max-w-md space-y-4">
                <p className="text-(--muted)">{t("shell.consentSignIn")}</p>
                <Auth mode={mode} setMode={setMode} done={() => setMode("in")} client={supabase} />
              </Card>
            )
          ) : !signedIn ? (
            <Landing auth={<Auth mode={mode} setMode={setMode} done={() => setMode("in")} client={supabase} />} />
          ) : (
            <div key={session!.user.id}>
              {view === "dashboard" && <Dashboard key={`dash-${dataTick}`} token={token} go={navigate} />}
              {view === "check" && <Scan token={token} />}
              {view === "data" && <Data key={`data-${dataTick}`} token={token} />}
              {view === "research" && RESEARCH && (
                <div className="space-y-6">
                  <p className="text-(--muted)">{t("research.intro")}</p>
                  <Projects token={token} />
                  <Search token={token} />
                </div>
              )}
              {view === "about" && <About />}
              {view === "account" && <Account token={token} onDeleted={() => supabase.auth.signOut({ scope: "local" })} />}
            </div>
          )}
        </Suspense>
      </main>

      <footer className="mt-12 space-y-2 border-t border-(--line) pt-5 pb-6 text-sm text-(--muted)">
        <p>{t("footer.disclaimer")}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>{t("footer.photosNotSaved")}</span>
          <span>{t("footer.notOfficial")}</span>
          {signedIn && (
            <Button variant="link" className="!min-h-8 !p-0 text-sm" onClick={() => navigate("data")}>
              {t("footer.seeData")}
            </Button>
          )}
        </div>
      </footer>
      </div>

      {signedIn && <BottomNav view={view} go={navigate} />}

      {MockBar && <MockBar onChange={() => setDataTick((n) => n + 1)} />}
    </div>
  );
}

async function boot() {
  let supabase = realSupabase;
  let initialView: View = "dashboard";
  let MockBar: ComponentType<{ onChange?: () => void }> | null = null;

  if (MOCK_MODE) {
    const [{ installMockNetwork, getMockInitialState }, { MockControls }] = await Promise.all([
      import("./mock/runtime"),
      import("./mock/MockControls"),
    ]);
    installMockNetwork();
    const state = getMockInitialState();
    supabase = state.supabase;
    if (state.initialView && ["dashboard", "check", "data", "about", "account"].includes(state.initialView)) {
      initialView = state.initialView as View;
    }
    MockBar = MockControls;
  }

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <I18nProvider>
        <AppInner supabase={supabase} initialView={initialView} MockBar={MockBar} />
      </I18nProvider>
    </StrictMode>,
  );
}

void boot();
