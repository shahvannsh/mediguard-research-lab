import { createClient, type Session } from "@supabase/supabase-js";
import { StrictMode, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { Projects } from "./Projects";
import { Scan } from "./Scan";
import { Account } from "./Account";
import { Search } from "./Search";
import "./style.css";

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = url && key ? createClient(url, key) : null;
type Mode = "in" | "up" | "reset" | "newpass";
const titles = { in: "Sign in", up: "Create account", reset: "Reset password", newpass: "Set new password" };

function Auth({ mode, setMode, done }: { mode: Mode; setMode: (m: Mode) => void; done: () => void }) {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), email = String(f.get("email")), password = String(f.get("password"));
    const redirect = window.location.origin, auth = supabase!.auth;
    setBusy(true); setMsg("");
    try {
      const { error } =
        mode === "in" ? await auth.signInWithPassword({ email, password })
        : mode === "up" ? await auth.signUp({ email, password, options: { emailRedirectTo: redirect } })
        : mode === "reset" ? await auth.resetPasswordForEmail(email, { redirectTo: redirect })
        : await auth.updateUser({ password });
      if (error) setMsg(error.message);
      else if (mode === "up") setMsg("Check your email to verify your account.");
      else if (mode === "reset") setMsg("If that account exists, a reset link is on its way.");
      else if (mode === "newpass") done();
    } catch { setMsg("Could not reach the sign-in service. Check your connection and try again."); }
    finally { setBusy(false); }
  }
  const go = (m: Mode, label: string) => <button type="button" className="link" onClick={() => { setMode(m); setMsg(""); }}>{label}</button>;
  return (
    <form key={mode} onSubmit={submit} className="mx-auto mt-12 max-w-sm space-y-4">
      <h1>{titles[mode]}</h1>
      {mode !== "newpass" && <label className="block">Email<input className="field" name="email" type="email" autoComplete="email" required /></label>}
      {mode !== "reset" && <label className="block">Password<input className="field" name="password" type="password" required
        minLength={mode === "in" ? undefined : 10} autoComplete={mode === "in" ? "current-password" : "new-password"} /></label>}
      <button className="btn" disabled={busy}>{titles[mode]}</button>
      <p role="status">{msg}</p>
      {mode !== "newpass" && <p className="flex gap-4">{mode !== "in" && go("in", "Sign in")}{mode !== "up" && go("up", "Create account")}{mode === "in" && go("reset", "Forgot password?")}</p>}
    </form>
  );
}

function App() {
  const [session, setSession] = useState<Session | null>(null), [mode, setMode] = useState<Mode>("in");
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);
  useEffect(() => supabase?.auth.onAuthStateChange((event, s) => {
    setSession(s);
    if (event === "PASSWORD_RECOVERY") setMode("newpass");
  }).data.subscription.unsubscribe, []);
  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-(--line) pb-4">
        <strong>MediGuard Research Lab</strong>
        <span className="flex gap-4">
          <button className="link" onClick={() => setDark(!dark)}>{dark ? "Light mode" : "Dark mode"}</button>
          {session && <button className="link" onClick={() => supabase!.auth.signOut()}>Sign out</button>}
        </span>
      </header>
      <main>
        {!supabase ? <p role="alert" className="mt-8">Sign-in is not configured. Add your Supabase URL and publishable key to apps/web/.env.local, then restart.</p>
          : session && mode !== "newpass" ? <div key={session.user.id}><Scan token={session.access_token} /><Projects token={session.access_token} /><Search token={session.access_token} />
              <Account token={session.access_token} onDeleted={() => supabase.auth.signOut({ scope: "local" })} /></div>
          : <Auth mode={mode} setMode={setMode} done={() => setMode("in")} />}
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
