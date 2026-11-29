"use client";

import { motion } from "framer-motion";
import { ArrowUpRight, MapPin, Trash2 } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { formatDateRange, formatMoney } from "@/lib/format";
import type { Currency } from "@/types/trip";
import { Topo } from "../Topo";

export interface CardData {
  id: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  travelers: number;
  budget: number;
  total: number;
  currency: Currency;
  stops: number;
  status: "draft" | "saved";
  updatedAt: string;
}

const TINTS = ["text-moss-700/25", "text-clay-500/25", "text-lake-500/30", "text-saffron-500/30"];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function SavedTripCard({ trip, index, onDelete }: { trip: CardData; index: number; onDelete: (t: CardData) => void }) {
  const h = hash(trip.id);
  const over = trip.total > trip.budget;
  return (
    <motion.li initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.06, 0.4), duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="group relative">
      <div className="ticket ticket-notch relative flex h-full flex-col transition-transform duration-300 group-hover:-translate-y-1">
        <div className="relative h-32 overflow-hidden rounded-t-[18px] border-b border-dashed border-ink/20 bg-paper-200/70">
          <Topo seed={h} rings={9} size={400} centers={2} className={cn("absolute inset-0 h-full w-full", TINTS[h % TINTS.length])} />
          <span className="absolute left-5 top-4 rounded-full border border-ink/25 bg-paper-50/80 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-ink-soft">{trip.status === "saved" ? "Saved" : "Draft"}</span>
          <span className="absolute bottom-3 left-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft"><MapPin size={13} className="text-clay-500" />{trip.destination}</span>
        </div>
        <div className="flex flex-1 flex-col p-5">
          <h3 className="font-display text-[24px] font-medium leading-tight text-ink">
            <Link href={`/trip/${trip.id}`} className="after:absolute after:inset-0 after:content-['']">{trip.title}</Link>
          </h3>
          <p className="mt-1.5 text-[13px] text-ink-muted">{formatDateRange(trip.startDate, trip.endDate)} · {trip.travelers} traveller{trip.travelers > 1 ? "s" : ""} · {trip.stops} stops</p>
          <div className="mt-auto flex items-end justify-between pt-5">
            <div>
              <p className={cn("font-display text-[22px] font-medium tabular-nums", over ? "text-clay-600" : "text-ink")}>{formatMoney(trip.total, trip.currency)}</p>
              <p className="text-[11.5px] text-ink-faint">est. of {formatMoney(trip.budget, trip.currency)}</p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-full border border-ink/15 text-ink transition-colors group-hover:border-clay-500 group-hover:bg-clay-500 group-hover:text-paper-50"><ArrowUpRight size={18} /></span>
          </div>
        </div>
      </div>
      <button onClick={() => onDelete(trip)} className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-paper-50/90 text-ink-muted opacity-0 shadow-card transition hover:text-clay-600 focus:opacity-100 group-hover:opacity-100" aria-label={`Delete ${trip.title}`}>
        <Trash2 size={14} />
      </button>
    </motion.li>
  );
}
