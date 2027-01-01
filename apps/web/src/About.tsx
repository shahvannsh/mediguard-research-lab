import { useI18n } from "./i18n/context";

/** Mission, vision and values laid out like an editorial manifesto (no bento boxes). */
export function About() {
  const { t } = useI18n();
  const pillars = [
    { key: "honest", num: "I.", title: t("about.honestTitle"), text: t("about.honestText") },
    { key: "private", num: "II.", title: t("about.privateTitle"), text: t("about.privateText") },
    { key: "evidence", num: "III.", title: t("about.evidenceTitle"), text: t("about.evidenceText") },
  ];

  return (
    <section id="about" aria-labelledby="about-h" className="space-y-6">
      <div className="border-b border-(--line-strong) pb-2">
        <h2 id="about-h" className="font-display text-2xl font-bold sm:text-3xl">
          {t("about.title")}
        </h2>
      </div>
      <div className="grid gap-6 md:grid-cols-2 md:gap-10">
        <div className="space-y-2 border-l-2 border-(--accent) pl-4">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-(--accent)">{t("about.missionLabel")}</p>
          <p className="font-display text-lg leading-relaxed sm:text-xl">{t("about.missionText")}</p>
        </div>
        <div className="space-y-2 border-l-2 border-(--line-strong) pl-4">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-(--muted)">{t("about.visionLabel")}</p>
          <p className="font-display text-lg leading-relaxed sm:text-xl">{t("about.visionText")}</p>
        </div>
      </div>
      <div className="grid gap-6 border-t border-(--line) pt-6 md:grid-cols-3 md:gap-0 md:divide-x md:divide-(--line)">
        {pillars.map((p, idx) => (
          <div key={p.key} className={`space-y-1.5 ${idx === 0 ? "md:pr-6" : idx === 1 ? "md:px-6" : "md:pl-6"}`}>
            <p className="font-display text-lg font-bold text-(--accent)">{p.num}</p>
            <h3 className="font-display text-xl font-bold">{p.title}</h3>
            <p className="text-(--muted)">{p.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
