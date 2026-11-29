"use client";

import { AnimatePresence, motion } from "framer-motion";
import { LogOut, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { useAuth } from "@/lib/client/auth";
import { Logo } from "./Logo";
import { Button, ButtonLink } from "./ui/Button";

const NAV = [
  { href: "/planner", label: "Plan a trip" },
  { href: "/dashboard", label: "Saved trips" },
  { href: "/#how", label: "How it works" },
];

function ModePill() {
  const { status } = useAuth();
  if (!status) return null;
  const f = status.features;
  const label = status.mode === "full" ? "Live AI" : status.mode === "partial" ? "Partly live" : "Demo engine";
  const dot = status.mode === "full" ? "bg-moss-400" : status.mode === "partial" ? "bg-saffron-400" : "bg-clay-300";
  const detail = [`LLM: ${f.openai ? "on" : "built-in"}`, `Places & routes: ${f.google ? "Google" : f.osm ? "OpenStreetMap" : "curated"}`, `Storage: ${f.supabase ? "Supabase" : "local"}`].join(" · ");
  return (
    <span title={detail} className="hidden items-center gap-2 rounded-full border border-ink/10 bg-paper-50 px-3 py-1.5 text-[11.5px] font-semibold text-ink-soft md:inline-flex">
      <span className={cn("h-2 w-2 rounded-full", dot)} />
      {label}
    </span>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const { user, authEnabled, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header className={cn("no-print sticky top-0 z-50 transition-all duration-300", scrolled ? "border-b border-ink/10 bg-paper/85 backdrop-blur-md" : "border-b border-transparent")}>
      <div className="container-page flex h-[68px] items-center justify-between gap-4">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV.map((n) => {
            const active = n.href === pathname;
            return (
              <Link key={n.href} href={n.href} className={cn("relative rounded-full px-4 py-2 text-[14px] font-medium transition-colors", active ? "text-ink" : "text-ink-muted hover:text-ink")}>
                {n.label}
                {active && <motion.span layoutId="nav-underline" className="absolute inset-x-4 -bottom-0.5 h-[2px] rounded-full bg-clay-500" />}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-2.5">
          <ModePill />
          {authEnabled ? (
            user ? (
              <div className="hidden items-center gap-2 md:flex">
                <span className="max-w-[160px] truncate text-[13px] text-ink-muted">{user.email}</span>
                <Button variant="ghost" size="sm" onClick={() => signOut()} aria-label="Sign out">
                  <LogOut size={15} /> Sign out
                </Button>
              </div>
            ) : (
              <ButtonLink href="/login" variant="secondary" size="sm" className="hidden md:inline-flex">
                Sign in
              </ButtonLink>
            )
          ) : null}
          <ButtonLink href="/planner" size="sm" className="hidden sm:inline-flex">
            Start planning
          </ButtonLink>
          <button className="grid h-10 w-10 place-items-center rounded-full border border-ink/15 bg-paper-50 md:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-ink/10 bg-paper md:hidden">
            <div className="container-page flex flex-col gap-1 py-4">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="rounded-xl px-3 py-3 text-[16px] font-medium text-ink hover:bg-ink/5">
                  {n.label}
                </Link>
              ))}
              {authEnabled && (user ? (
                <button className="rounded-xl px-3 py-3 text-left text-[16px] font-medium text-ink hover:bg-ink/5" onClick={() => signOut()}>
                  Sign out ({user.email})
                </button>
              ) : (
                <Link href="/login" className="rounded-xl px-3 py-3 text-[16px] font-medium text-ink hover:bg-ink/5">
                  Sign in
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
