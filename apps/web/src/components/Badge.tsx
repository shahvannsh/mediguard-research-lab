import type { ReactNode } from "react";
import { IconAlertOctagon, IconAlertTriangle, IconInfo, IconShield } from "./Icons";

export type BadgeTone = "danger" | "warning" | "info" | "neutral";

const TONE: Record<BadgeTone, string> = {
  danger: "border-(--bad-line) bg-(--bad-bg) text-(--bad)",
  warning: "border-(--warn-line) bg-(--warn-bg) text-(--warn)",
  info: "border-(--info-line) bg-(--info-bg) text-(--info)",
  neutral: "border-(--line-strong)/70 bg-(--panel-2) text-(--muted)",
};

const ICON: Record<BadgeTone, ReactNode> = {
  danger: <IconAlertOctagon size={13} />,
  warning: <IconAlertTriangle size={13} />,
  info: <IconInfo size={13} />,
  neutral: <IconShield size={13} />,
};

export function Badge({ tone, children, withIcon = true, className = "" }: { tone: BadgeTone; children: ReactNode; withIcon?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-[3px] border-[1.25px] px-2 py-0.5 font-mono text-xs font-bold uppercase tracking-wide leading-snug ${TONE[tone]} ${className}`.trim()}>
      {withIcon && ICON[tone]}
      <span>{children}</span>
    </span>
  );
}
