import type { ReactNode } from "react";
import { IconAlertOctagon, IconAlertTriangle, IconHelpCircle, IconInfo, IconShieldInfo } from "./Icons";

export type BannerTone = "danger" | "warning" | "caution" | "info" | "neutral";

type Props = {
  tone: BannerTone;
  title?: ReactNode;
  children?: ReactNode;
  role?: "alert" | "status";
  prominent?: boolean;
  className?: string;
};

const TONE_CLASS: Record<BannerTone, string> = {
  danger: "border-(--bad-line) bg-(--bad-bg) text-(--bad)",
  warning: "border-(--warn-line) bg-(--warn-bg) text-(--warn)",
  caution: "border-(--caution-line) bg-(--caution-bg) text-(--caution)",
  info: "border-(--info-line) bg-(--info-bg) text-(--info)",
  neutral: "border-(--line-strong) bg-(--panel-2) text-(--ink)",
};

const ICON: Record<BannerTone, (size: number) => ReactNode> = {
  danger: (s) => <IconAlertOctagon size={s} />,
  warning: (s) => <IconAlertTriangle size={s} />,
  caution: (s) => <IconShieldInfo size={s} />,
  info: (s) => <IconInfo size={s} />,
  neutral: (s) => <IconHelpCircle size={s} />,
};

export function Banner({ tone, title, children, role, prominent = false, className = "" }: Props) {
  const iconSize = prominent ? 28 : 22;
  const padding = prominent ? "p-4 sm:p-6" : "p-3.5 sm:p-4";
  const border = prominent
    ? "border-[1.5px] border-l-[6px] shadow-[3px_3px_0_color-mix(in_srgb,currentColor_18%,transparent)]"
    : "border border-l-4";
  return (
    <div
      role={role}
      className={`flex items-start gap-3 rounded-md ${border} ${padding} ${TONE_CLASS[tone]} ${className}`.trim()}
    >
      <span className="mt-0.5 shrink-0">{ICON[tone](iconSize)}</span>
      <div className="min-w-0 flex-1 space-y-1">
        {title && (
          <div className={prominent ? "font-display text-2xl font-bold leading-tight tracking-tight sm:text-[1.8rem]" : "font-semibold leading-snug"}>
            {title}
          </div>
        )}
        {children && <div className="text-base leading-relaxed text-(--ink)">{children}</div>}
      </div>
    </div>
  );
}
