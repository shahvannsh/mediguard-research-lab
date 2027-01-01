import type { ReactNode } from "react";
import type { View } from "../Dashboard";
import { useI18n } from "../i18n/context";
import type { MessageKey } from "../i18n/types";
import { IconCamera, IconDatabase, IconHome, IconUser } from "./Icons";

const ITEMS: { view: View; labelKey: MessageKey; short: string; icon: ReactNode }[] = [
  { view: "dashboard", labelKey: "nav.dashboard", short: "Home", icon: <IconHome size={19} /> },
  { view: "check", labelKey: "nav.check", short: "Check", icon: <IconCamera size={20} /> },
  { view: "data", labelKey: "nav.data", short: "Data", icon: <IconDatabase size={19} /> },
  { view: "account", labelKey: "nav.account", short: "Account", icon: <IconUser size={19} /> },
];

/** Flat paper bottom index bar shown only on small screens when signed in. */
export function BottomNav({ view, go }: { view: View; go: (v: View) => void }) {
  const { t } = useI18n();
  return (
    <nav
      aria-label="Quick navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t-[1.5px] border-(--line-strong) bg-(--panel) pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {ITEMS.map((item) => {
          const active = view === item.view;
          return (
            <li key={item.view}>
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                aria-label={t(item.labelKey)}
                onClick={() => go(item.view)}
                className={`relative flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                  active ? "text-(--accent)" : "text-(--muted) hover:text-(--ink)"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 top-0 h-[3px] bg-(--accent)"
                  />
                )}
                {item.icon}
                <span className="font-mono text-[11px] uppercase tracking-wider">{item.short}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
