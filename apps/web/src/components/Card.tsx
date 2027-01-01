import type { HTMLAttributes, ReactNode } from "react";

export type CardVariant = "default" | "hero" | "subtle" | "danger";

type Props = HTMLAttributes<HTMLDivElement> & {
  variant?: CardVariant;
  padded?: boolean;
  children: ReactNode;
};

const VARIANT: Record<CardVariant, string> = {
  default: "rounded-md border border-(--line-strong)/65 bg-(--panel)",
  hero: "mg-hero",
  subtle: "rounded-md border border-dashed border-(--line-strong)/70 bg-(--panel-2)/65",
  danger: "rounded-md border-[1.5px] border-l-[5px] border-(--bad-line) bg-(--bad-bg)",
};

export function Card({ variant = "default", padded = true, className = "", children, ...rest }: Props) {
  const pad = padded ? (variant === "hero" ? "p-5 sm:p-7" : "p-4 sm:p-5") : "";
  return (
    <div className={`${VARIANT[variant]} ${pad} ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}
