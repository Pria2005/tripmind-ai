"use client";

import Link from "next/link";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "moss" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold tracking-tight transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 active:translate-y-px select-none whitespace-nowrap";

const variants: Record<Variant, string> = {
  primary: "bg-clay-500 text-paper-50 shadow-[0_1px_0_rgba(255,255,255,.25)_inset,0_8px_18px_-8px_rgba(156,70,39,.65)] hover:bg-clay-600",
  secondary: "border border-ink/20 bg-paper-50 text-ink hover:border-ink/40 hover:bg-paper-200/60",
  ghost: "text-ink-soft hover:bg-ink/5 hover:text-ink",
  moss: "bg-moss-700 text-paper-50 shadow-[0_8px_18px_-10px_rgba(39,61,39,.8)] hover:bg-moss-800",
  danger: "border border-clay-300 bg-clay-50 text-clay-700 hover:bg-clay-100",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-[13px]",
  md: "h-11 px-6 text-[14.5px]",
  lg: "h-[52px] px-8 text-[16px]",
};

interface Common {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, Common & ButtonHTMLAttributes<HTMLButtonElement>>(function Button(
  { variant = "primary", size = "md", className, children, type = "button", ...rest },
  ref
) {
  return (
    <button ref={ref} type={type} className={cn(base, variants[variant], sizes[size], className)} {...rest}>
      {children}
    </button>
  );
});

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...rest
}: Common & { href: string } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  return (
    <Link href={href} className={cn(base, variants[variant], sizes[size], className)} {...rest}>
      {children}
    </Link>
  );
}
