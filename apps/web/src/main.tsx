import { createClient, type Session } from "@supabase/supabase-js";
import { StrictMode, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { Projects } from "./Projects";
import { Scan } from "./Scan";
import { Logo } from "./Logo";
import { Dashboard, type View } from "./Dashboard";
import { Landing } from "./Landing";
import { About } from "./About";
import { Consent } from "./Consent";
import { Data } from "./Data";
import { Account } from "./Account";
import { Turnstile, turnstileOn } from "./Turnstile";
import { Search } from "./Search";
import "./style.css";

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = url && key ? createClient(url, key) : null;
type Mode = "in" | "up" | "reset" | "newpass";
const titles = { in: "Sign in", up: "Create account", reset: "Reset password", newpass: "Set new password" };

export function Auth({ mode, setMode, done }: { mode: Mode; setMode: (m: Mode) => void; done: () => void }) {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [captcha, setCaptcha] = useState(""), [tries, setTries] = useState(0);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), email = String(f.get("email")), password = String(f.get("password"));
    const redirect = window.location.origin, auth = supabase!.auth;
    if (turnstileOn && mode !== "newpass" && !captcha) return setMsg("Please complete the check below first.");
    const captchaToken = captcha || undefined;
    setBusy(true); setMsg("");
    try {
      const { error } =
        mode === "in" ? await auth.signInWithPassword({ email, password, options: { captchaToken } })
        : mode === "up" ? await auth.signUp({ email, password, options: { emailRedirectTo: redirect, captchaToken } })
        : mode === "reset" ? await auth.resetPasswordForEmail(email, { redirectTo: redirect, captchaToken })
        : await auth.updateUser({ password });
      if (error) setMsg(error.message);
      else if (mode === "up") setMsg("Check your email to verify your account.");
      else if (mode === "reset") setMsg("If that account exists, a reset link is on its way.");
      else if (mode === "newpass") done();
    } catch { setMsg("Could not reach the sign-in service. Check your connection and try again."); }
    finally { setBusy(false); setTries((t) => t + 1); }
  }
  const go = (m: Mode, label: string) => <button type="button" className="link" onClick={() => { setMode(m); setMsg(""); }}>{label}</button>;
  return (
    <form key={mode} onSubmit={submit} className="space-y-4">
      <h2 className="text-2xl font-semibold" style={{ fontFamily: "Georgia, serif" }}>{titles[mode]}</h2>
      {mode !== "newpass" && <label className="block">Email<input className="field" name="email" type="email" autoComplete="email" required /></label>}
      {mode !== "reset" && <label className="block">Password<input className="field" name="password" type="password" required
        minLength={mode === "in" ? undefined : 10} autoComplete={mode === "in" ? "current-password" : "new-password"} /></label>}
      {mode !== "newpass" && <Turnstile onToken={setCaptcha} resetKey={tries} />}
      <button className="btn" disabled={busy}>{titles[mode]}</button>
      <p role="status">{msg}</p>
      {mode !== "newpass" && <p className="flex gap-4">{mode !== "in" && go("in", "Sign in")}{mode !== "up" && go("up", "Create account")}{mode === "in" && go("reset", "Forgot password?")}</p>}
    </form>
  );
}

/** Research tools are for the MediGuard paper. They stay off in a public build unless VITE_RESEARCH_TOOLS=1. */
const RESEARCH = import.meta.env.VITE_RESEARCH_TOOLS === "1";
const NAV: [View, string][] = ([["dashboard", "Dashboard"], ["check", "Check a medicine"], ["data", "Our data"], ["research", "Research tools"], ["about", "About"], ["account", "Account"]] as [View, string][])
  .filter(([v]) => RESEARCH || v !== "research");

function App() {
  const [session, setSession] = useState<Session | null>(null), [mode, setMode] = useState<Mode>("in"), [view, setView] = useState<View>("dashboard");
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);
  useEffect(() => supabase?.auth.onAuthStateChange((event, s) => {
    setSession(s);
    if (event === "PASSWORD_RECOVERY") setMode("newpass");
    if (event === "SIGNED_OUT") setView("dashboard");
  }).data.subscription.unsubscribe, []);
  const signedIn = Boolean(session) && mode !== "newpass", token = session?.access_token ?? "", onConsent = window.location.pathname === "/oauth/consent";
  return (
    <div className="mx-auto max-w-5xl px-4 py-4">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 py-2">
        <span className="flex items-center gap-2"><Logo size={34} /><strong className="text-xl tracking-tight">MediGuard</strong></span>
        {signedIn && <nav aria-label="Main" className="flex flex-wrap gap-4">
          {NAV.map(([v, label]) => <button key={v} className={`link ${view === v ? "font-semibold" : ""}`} aria-current={view === v ? "page" : undefined} onClick={() => setView(v)}>{label}</button>)}
        </nav>}
        <span className="flex gap-4">
          <button className="link" onClick={() => setDark(!dark)}>{dark ? "Light mode" : "Dark mode"}</button>
          {session && <button className="link" onClick={() => supabase!.auth.signOut()}>Sign out</button>}
        </span>
      </header>
      <main>
        {!supabase ? <p role="alert">Sign-in is not configured. Add your Supabase URL and publishable key to apps/web/.env.local, then restart.</p>
          : onConsent ? (signedIn ? <Consent supabase={supabase} /> : <div className="mx-auto max-w-md space-y-3"><p>Sign in to connect an AI app to MediGuard.</p><Auth mode={mode} setMode={setMode} done={() => setMode("in")} /></div>)
          : !signedIn ? <Landing auth={<Auth mode={mode} setMode={setMode} done={() => setMode("in")} />} />
          : <div key={session!.user.id}>
              {view === "dashboard" && <Dashboard token={token} go={setView} />}
              {view === "check" && <Scan token={token} />}
              {view === "data" && <Data token={token} />}
              {view === "research" && RESEARCH && <><p className="text-(--muted)">Tools for the MediGuard research paper.</p><Projects token={token} /><Search token={token} /></>}
              {view === "about" && <About />}
              {view === "account" && <Account token={token} onDeleted={() => supabase.auth.signOut({ scope: "local" })} />}
            </div>}
      </main>
      <footer className="mt-16 border-t border-(--line) pt-4 text-sm text-(--muted)">
        MediGuard gives information, not medical advice. It cannot prove that a medicine is genuine or safe. If you are unsure about a medicine, ask a pharmacist or doctor, and report suspected fakes to your state drug control office or CDSCO.
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
