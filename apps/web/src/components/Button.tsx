import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "link";
export type ButtonSize = "md" | "lg";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  children: ReactNode;
};

const VARIANT: Record<ButtonVariant, string> = {
  primary: "btn",
  secondary: "btn-secondary inline-flex items-center justify-center gap-2 font-semibold cursor-pointer",
  ghost:
    "inline-flex items-center justify-center gap-2 rounded-md font-medium text-(--ink) hover:bg-(--panel-2) disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer transition-colors",
  danger:
    "inline-flex items-center justify-center gap-2 rounded-md border-[1.5px] border-(--bad-line) bg-(--bad-bg) font-semibold text-(--bad) shadow-[2px_2px_0_var(--bad-line)] hover:brightness-95 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-55 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer transition-all",
  link:
    "inline-flex items-center gap-1.5 min-h-11 px-1 text-left link disabled:opacity-55 disabled:cursor-not-allowed",
};

const SIZE: Record<ButtonSize, string> = {
  md: "min-h-11 px-4 py-2 text-base",
  lg: "min-h-12 px-5 py-3 text-base",
};

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className = "",
  type = "button",
  children,
  ...rest
}: Props) {
  const sizing = variant === "link" ? "" : SIZE[size];
  const width = fullWidth ? "w-full" : "";
  return (
    <button type={type} className={`${VARIANT[variant]} ${sizing} ${width} ${className}`.trim()} {...rest}>
      {children}
    </button>
  );
}
