"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import type { GenerationProgress } from "@/types/trip";
import { Button } from "../ui/Button";
import { Topo } from "../Topo";

const STAGES: { id: GenerationProgress["stage"]; label: string }[] = [
  { id: "validating", label: "Reading your brief" },
  { id: "geocoding", label: "Locating the destination" },
  { id: "retrieving", label: "Consulting local guides" },
  { id: "discovering", label: "Finding real places worth the trip" },
  { id: "planning", label: "Drafting day by day" },
  { id: "routing", label: "Checking travel times" },
  { id: "validating-plan", label: "Stress-testing the plan" },
  { id: "finalizing", label: "Binding the itinerary" },
];

export function GeneratingOverlay({ open, current, message, destination, onCancel }: { open: boolean; current: GenerationProgress["stage"] | null; message: string; destination: string; onCancel: () => void }) {
  const idx = current ? STAGES.findIndex((s) => s.id === current) : 0;
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] grid place-items-center bg-paper/95 p-6 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true" aria-label="Generating your itinerary">
          <Topo seed={21} rings={14} size={900} className="pointer-events-none absolute inset-0 h-full w-full text-moss-700/20" />
          <div className="relative w-full max-w-md">
            <p className="eyebrow">Now planning</p>
            <h2 className="mt-2 font-display text-[40px] font-medium leading-[1.05] text-ink">{destination || "your trip"}</h2>
            <ol className="mt-8 space-y-3.5">
              {STAGES.map((s, i) => {
                const done = i < idx;
                const active = i === idx;
                return (
                  <li key={s.id} className="flex items-center gap-3.5">
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] transition-colors ${done ? "border-moss-600 bg-moss-600 text-paper-50" : active ? "border-clay-500 text-clay-600" : "border-ink/15 text-ink-faint"}`}>
                      {done ? <Check size={13} strokeWidth={3} /> : active ? <span className="h-2 w-2 animate-pulse rounded-full bg-clay-500" /> : i + 1}
                    </span>
                    <span className={`text-[15px] transition-colors ${active ? "font-semibold text-ink" : done ? "text-ink-muted" : "text-ink-faint"}`}>{s.label}</span>
                  </li>
                );
              })}
            </ol>
            <p className="mt-6 min-h-[2.5rem] text-[13.5px] italic text-ink-muted" aria-live="polite">{message}</p>
            <Button variant="ghost" size="sm" className="mt-4" onClick={onCancel}>Cancel</Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
