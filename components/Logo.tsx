import Link from "next/link";
import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="14" stroke="currentColor" strokeWidth="1.5" />
      <path d="M6.5 21.5c3.4-1.2 4.6-4.8 7.2-6.2 2.2-1.2 3.7.4 5.6-.9 1.6-1.1 2.3-3.3 5.2-4.4" stroke="#BC5A35" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="0.1 3.4" />
      <circle cx="23.5" cy="10.2" r="2.6" fill="#BC5A35" />
      <circle cx="23.5" cy="10.2" r="0.9" fill="#FBF8F2" />
      <circle cx="7.4" cy="21.2" r="1.6" fill="currentColor" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("group inline-flex items-center gap-2.5 text-moss-800", className)} aria-label="TripMind AI — home">
      <LogoMark className="transition-transform duration-500 group-hover:rotate-[24deg]" />
      <span className="font-display text-[22px] font-semibold leading-none tracking-tight text-ink">
        TripMind<span className="ml-1 align-super text-[10px] font-bold tracking-[0.14em] text-clay-500">AI</span>
      </span>
    </Link>
  );
}
