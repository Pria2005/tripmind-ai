"use client";

import { motion } from "framer-motion";
import { Info } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import type { BudgetBreakdown as Budget } from "@/types/trip";

const PARTS: { key: "accommodation" | "food" | "transport" | "activities" | "misc"; label: string; color: string }[] = [
  { key: "accommodation", label: "Stay", color: "#2F5565" },
  { key: "food", label: "Food", color: "#BC5A35" },
  { key: "transport", label: "Transport", color: "#3A5E38" },
  { key: "activities", label: "Activities", color: "#C99A2B" },
  { key: "misc", label: "Buffer", color: "#8F9890" },
];

const STATUS = {
  within: { label: "Within budget", cls: "bg-moss-100 text-moss-800" },
  tight: { label: "Tight", cls: "bg-saffron-100 text-saffron-800" },
  over: { label: "Over budget", cls: "bg-clay-100 text-clay-700" },
} as const;

export function BudgetBreakdown({ budget: b }: { budget: Budget }) {
  const denom = Math.max(b.total, b.budget, 1);
  const pct = Math.min(100, (b.total / Math.max(b.budget, 1)) * 100);
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Estimated total</p>
          <p className="mt-1 font-display text-[40px] font-medium leading-none tabular-nums text-ink">{formatMoney(b.total, b.currency)}</p>
          <p className="mt-1.5 text-[13px] text-ink-muted">of {formatMoney(b.budget, b.currency)} budget · {b.difference >= 0 ? `${formatMoney(b.difference, b.currency)} spare` : `${formatMoney(-b.difference, b.currency)} over`}</p>
        </div>
        <span className={cn("rounded-full px-3 py-1 text-[12px] font-semibold", STATUS[b.status].cls)}>{STATUS[b.status].label}</span>
      </div>

      <div className="mt-5" role="img" aria-label={`Budget used: ${Math.round(pct)}%`}>
        <div className="flex h-3 overflow-hidden rounded-full bg-paper-300/70">
          {PARTS.map((p, i) => (
            <motion.div key={p.key} initial={{ width: 0 }} animate={{ width: `${(b[p.key] / denom) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }} style={{ background: p.color }} title={`${p.label}: ${formatMoney(b[p.key], b.currency)}`} />
          ))}
        </div>
        <div className="relative mt-1 h-3">
          <span className="absolute -translate-x-1/2 text-[10px] text-ink-faint" style={{ left: `${Math.min(100, (b.budget / denom) * 100)}%` }}>▲ budget</span>
        </div>
      </div>

      <ul className="mt-3 divide-y divide-ink/10 text-[14px]">
        {PARTS.map((p) => (
          <li key={p.key} className="flex items-center justify-between py-2.5">
            <span className="flex items-center gap-2.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />{p.label}</span>
            <span className="tabular-nums text-ink-soft">{formatMoney(b[p.key], b.currency)}</span>
          </li>
        ))}
      </ul>

      <details className="mt-4 rounded-xl bg-paper-200/60 p-3.5 text-[12.5px] text-ink-muted">
        <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-ink-soft"><Info size={14} /> How this is estimated</summary>
        <ul className="mt-2.5 list-disc space-y-1 pl-5 leading-relaxed">
          {b.assumptions.map((a, i) => <li key={i}>{a}</li>)}
          <li>All figures are estimates, not verified prices.</li>
        </ul>
      </details>
    </div>
  );
}
