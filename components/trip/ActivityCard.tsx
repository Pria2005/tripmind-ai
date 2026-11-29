"use client";

import { motion } from "framer-motion";
import { AlertTriangle, ArrowDown, ArrowUp, Clock, ExternalLink, Lightbulb, Star, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { CATEGORY_META } from "@/lib/constants";
import { formatClock, formatDuration, formatMoney, fromMinutes, toMinutes } from "@/lib/format";
import type { Activity, Currency } from "@/types/trip";

interface Props {
  activity: Activity;
  index: number;
  total: number;
  color: string;
  currency: Currency;
  selected: boolean;
  onSelect: () => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}

export function ActivityCard({ activity: a, index, total, color, currency, selected, onSelect, onMove, onRemove }: Props) {
  const meta = CATEGORY_META[a.category];
  const end = fromMinutes(toMinutes(a.startTime) + a.durationMinutes);
  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -24 }}
      transition={{ type: "spring", stiffness: 380, damping: 34 }}
      onClick={onSelect}
      className={cn("group relative flex gap-4 rounded-2xl border bg-paper-50 p-4 transition-shadow sm:p-5", selected ? "border-ink/40 shadow-lift" : "border-ink/10 shadow-card hover:shadow-lift")}
      aria-label={`${index + 1}. ${a.name}`}
    >
      <div className="flex shrink-0 flex-col items-center">
        <span className="grid h-8 w-8 place-items-center rounded-full text-[13px] font-bold text-paper-50" style={{ background: color }}>{index + 1}</span>
        <span className="mt-2 w-px flex-1 border-l border-dashed border-ink/20" aria-hidden />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-muted">
          <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-ink"><Clock size={13} />{formatClock(a.startTime)}<span className="font-normal text-ink-faint"> – {formatClock(end)}</span></span>
          <span className="rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold" style={{ color: meta.color, background: meta.bg }}>{meta.label}</span>
          <span>{formatDuration(a.durationMinutes)}</span>
          <span className="tabular-nums">{a.estimatedCost > 0 ? `≈ ${formatMoney(a.estimatedCost, currency)}` : "Free"}</span>
        </div>

        <h4 className="mt-1.5 font-display text-[21px] font-medium leading-tight text-ink">{a.name}</h4>

        {a.rating ? (
          <p className="mt-1 inline-flex items-center gap-1 text-[12.5px] text-ink-muted"><Star size={13} className="fill-saffron-400 text-saffron-400" /> {a.rating.toFixed(1)}{a.ratingCount ? ` · ${a.ratingCount.toLocaleString()} reviews` : ""}</p>
        ) : null}

        <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{a.description}</p>

        {a.tip && (
          <p className="mt-3 flex gap-2 rounded-xl bg-saffron-100/60 px-3 py-2 text-[13px] leading-snug text-ink-soft">
            <Lightbulb size={15} className="mt-0.5 shrink-0 text-saffron-600" /> {a.tip}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-ink-faint">
          {a.address && <span className="truncate">{a.address}</span>}
          {a.hoursNote && <span>{a.hoursNote}</span>}
          {a.placeSource === "unmatched" && (
            <span className="inline-flex items-center gap-1 font-medium text-clay-600" title="This suggestion could not be matched to a verified map listing.">
              <AlertTriangle size={12} /> Unverified location
            </span>
          )}
          {a.generic && <span className="italic">Flexible stop — pick any well-reviewed local spot</span>}
          {a.mapsUrl && (
            <a href={a.mapsUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 font-medium text-lake-600 hover:underline">
              Open in Maps <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>

      <div className="no-print flex shrink-0 flex-col items-center gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100" onClick={(e) => e.stopPropagation()}>
        <button className="grid h-8 w-8 place-items-center rounded-full text-ink-muted hover:bg-ink/5 hover:text-ink disabled:opacity-25" onClick={() => onMove(-1)} disabled={index === 0} aria-label={`Move ${a.name} earlier`}><ArrowUp size={16} /></button>
        <button className="grid h-8 w-8 place-items-center rounded-full text-ink-muted hover:bg-ink/5 hover:text-ink disabled:opacity-25" onClick={() => onMove(1)} disabled={index === total - 1} aria-label={`Move ${a.name} later`}><ArrowDown size={16} /></button>
        <button className="grid h-8 w-8 place-items-center rounded-full text-ink-muted hover:bg-clay-50 hover:text-clay-600" onClick={onRemove} aria-label={`Remove ${a.name}`}><Trash2 size={15} /></button>
      </div>
    </motion.article>
  );
}
