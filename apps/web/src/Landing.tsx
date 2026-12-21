import type { ReactNode } from "react";
import { About } from "./About";

const steps = [
  ["1", "Photograph the pack", "Take a sharp, close photo of the batch number, expiry date and any QR code."],
  ["2", "We read and compare", "The batch, expiry and code are read from the photo and compared with each other and with official alert lists."],
  ["3", "Get clear next steps", "You see warning signs, what could not be checked, and advice, including when to ask a pharmacist."],
];

/** Public landing page. `auth` is the sign-in form. */
export function Landing({ auth }: { auth: ReactNode }) {
  const card = "rounded-xl border border-(--line) bg-(--panel) p-5";
  return (
    <div className="space-y-16 pb-16">
      <section className="grid items-center gap-8 rounded-2xl border border-(--line) px-6 py-10 md:grid-cols-2 md:px-10"
        style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--accent) 16%, var(--panel)), color-mix(in srgb, var(--accent2) 10%, var(--panel)))" }}>
        <div className="space-y-4">
          <p className="text-sm font-semibold uppercase tracking-wide text-(--accent)">Medicine safety check</p>
          <h1 className="!text-4xl !leading-tight">Check your medicine for warning signs</h1>
          <p className="text-lg text-(--muted)">Photograph a medicine pack. MediGuard reads the batch, expiry and QR code, compares them with official alert lists, and tells you what it found and what it could not check.</p>
          <p className="text-sm text-(--muted)">It cannot prove a medicine is genuine. When in doubt, ask a pharmacist.</p>
        </div>
        <div className={card}>{auth}</div>
      </section>

      <section aria-labelledby="how-h" className="space-y-4">
        <h2 id="how-h" className="text-2xl font-semibold" style={{ fontFamily: "Georgia, serif" }}>How it works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {steps.map(([n, t, d]) => <div key={n} className={card}>
            <span className="grid h-8 w-8 place-items-center rounded-full font-bold" style={{ background: "linear-gradient(135deg, var(--accent), var(--accent2))", color: "var(--on)" }}>{n}</span>
            <h3 className="mt-3 font-semibold">{t}</h3><p className="mt-1 text-(--muted)">{d}</p></div>)}
        </div>
      </section>

      <About />

      <section aria-labelledby="limits-h" className="space-y-4">
        <h2 id="limits-h" className="text-2xl font-semibold" style={{ fontFamily: "Georgia, serif" }}>What MediGuard can and cannot do</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className={card}><h3 className="font-semibold">✔ It can</h3>
            <ul className="mt-2 list-disc pl-5 text-(--muted)"><li>Read batch, expiry and QR codes from a clear photo</li><li>Spot mismatches between the code and the printed text</li>
              <li>Flag expired medicines</li><li>Match a batch with alerts from regulators, when those lists are loaded</li></ul></div>
          <div className={card}><h3 className="font-semibold">✘ It cannot</h3>
            <ul className="mt-2 list-disc pl-5 text-(--muted)"><li>Prove that a medicine is genuine or safe</li><li>Tell a counterfeit from how a pack or tablet looks</li>
              <li>Check loose tablets with no pack</li><li>Replace a pharmacist, a doctor or a laboratory test</li></ul></div>
        </div>
      </section>
    </div>
  );
}
