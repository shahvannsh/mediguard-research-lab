/** Mission, vision and values. Draft wording: edit it to match your organisation's own statements. */
export function About() {
  const card = "rounded-xl border border-(--line) bg-(--panel) p-6";
  return (
    <section id="about" aria-labelledby="about-h" className="space-y-6">
      <h2 id="about-h" className="text-2xl font-semibold" style={{ fontFamily: "Georgia, serif" }}>Our mission and vision</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <div className={card}><p className="text-sm font-semibold uppercase tracking-wide text-(--accent)">Mission</p>
          <p className="mt-2 text-lg">To help people notice warning signs of counterfeit, substandard and expired medicines before they use them, and to point them to a pharmacist or the regulator whenever something looks wrong.</p></div>
        <div className={card}><p className="text-sm font-semibold uppercase tracking-wide text-(--accent)">Vision</p>
          <p className="mt-2 text-lg">A future where checking a medicine takes seconds, every pack can be compared with trusted records, and fake medicines have fewer places to hide.</p></div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[["Honest", "We never tell you a medicine is genuine or safe. A photo cannot prove that. We tell you what we found and what we could not check."],
          ["Private", "Photos are checked and not saved. The AI helper sees only the text read from your photos and your answers, never the photos."],
          ["Evidence-based", "Alerts come from official regulators, such as CDSCO and WHO, and every match links to its source."]].map(([t, d]) =>
          <div key={t} className={card}><h3 className="font-semibold">{t}</h3><p className="mt-1 text-(--muted)">{d}</p></div>)}
      </div>
    </section>
  );
}
