"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Compass } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "../ui/Button";
import { Topo } from "../Topo";

const STOPS = [
  { t: "08:30", n: "Raja's Seat at first light", c: "Viewpoint" },
  { t: "11:00", n: "Abbey Falls, before the crowds", c: "Nature" },
  { t: "13:15", n: "Pandi curry lunch in Madikeri", c: "Food" },
  { t: "16:30", n: "Namdroling Monastery", c: "Culture" },
];
const ROW = 64;
const PX = [22, 52, 18, 48];

function SampleTicket() {
  const reduce = useReducedMotion();
  const path = "M62 38 C 110 40, 110 90, 150 96 S 90 150, 118 168 S 200 190, 232 214";
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 30, rotate: 2 }} animate={{ opacity: 1, y: 0, rotate: -1.5 }} transition={{ duration: 0.9, delay: 0.25, ease: [0.22, 1, 0.36, 1] }} className="ticket ticket-notch relative w-full max-w-[420px]" style={{ ["--notch-y" as string]: "118px" }}>
      <div className="relative h-[118px] overflow-hidden rounded-t-[18px] border-b border-dashed border-ink/25 bg-moss-700 text-paper-50">
        <Topo seed={12} rings={12} size={420} centers={2} className="absolute inset-0 h-full w-full text-paper-50/20" />
        <div className="relative flex h-full flex-col justify-between p-5">
          <div className="flex items-start justify-between">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-paper-200">Day 1 · Coorg</p>
            <span className="rotate-6 rounded border-2 border-clay-300 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-clay-200">Checked</span>
          </div>
          <p className="font-display text-[26px] font-medium leading-none">Mist, falls &amp; slow coffee</p>
        </div>
      </div>
      <div className="p-5 pt-6">
        <div className="flex gap-4">
          <svg viewBox={`0 0 70 ${ROW * STOPS.length}`} width="70" height={ROW * STOPS.length} className="shrink-0" fill="none" aria-hidden>
            <defs>
              <clipPath id="route-reveal">
                <motion.rect x="0" y="0" width="70" initial={reduce ? false : { height: 0 }} animate={{ height: ROW * STOPS.length }} transition={{ duration: 2.2, delay: 0.8, ease: "easeInOut" }} />
              </clipPath>
            </defs>
            <path
              clipPath="url(#route-reveal)"
              d={`M${PX[0]} ${ROW / 2} ` + STOPS.slice(1).map((_, i) => `C ${PX[i]} ${ROW * (i + 1)}, ${PX[i + 1]} ${ROW * (i + 0.5)}, ${PX[i + 1]} ${ROW * (i + 1.5)}`).join(" ")}
              stroke="#BC5A35" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="2 7"
            />
            {STOPS.map((s, i) => (
              <motion.g key={s.n} initial={reduce ? false : { opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.8 + i * 0.5, type: "spring", stiffness: 300, damping: 18 }} style={{ transformOrigin: `${PX[i]}px ${ROW * (i + 0.5)}px` }}>
                <circle cx={PX[i]} cy={ROW * (i + 0.5)} r="12" fill="#2F4C2E" stroke="#FBF8F2" strokeWidth="2.5" />
                <text x={PX[i]} y={ROW * (i + 0.5) + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#FBF8F2">{i + 1}</text>
              </motion.g>
            ))}
          </svg>
          <ol className="flex-1">
            {STOPS.map((s, i) => (
              <motion.li key={s.n} initial={reduce ? false : { opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.9 + i * 0.45 }} className="flex flex-col justify-center border-b border-dashed border-ink/10 last:border-0" style={{ height: ROW }}>
                <span className="text-[12px] font-semibold tabular-nums text-ink">{s.t} <span className="font-normal uppercase tracking-wider text-ink-faint">· {s.c}</span></span>
                <span className="font-display text-[17px] leading-tight text-ink-soft">{s.n}</span>
              </motion.li>
            ))}
          </ol>
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-dashed border-ink/20 pt-4 text-[12px] text-ink-muted">
          <span>3 h 10 min on the road</span>
          <span className="font-semibold text-ink">≈ ₹4,150 · day total</span>
        </div>
      </div>
    </motion.div>
  );
}

export function Hero({ destinations }: { destinations: { slug: string; name: string }[] }) {
  const router = useRouter();
  const [dest, setDest] = useState("");
  const go = (name: string) => router.push(`/planner${name.trim() ? `?destination=${encodeURIComponent(name.trim())}` : ""}`);
  return (
    <section className="relative overflow-hidden">
      <Topo seed={3} rings={16} size={1000} className="pointer-events-none absolute -left-60 -top-60 h-[880px] w-[880px] text-moss-700/[0.13]" />
      <div className="container-page relative grid items-center gap-14 pb-20 pt-12 lg:grid-cols-[1.15fr_1fr] lg:pb-28 lg:pt-20">
        <div>
          <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="eyebrow inline-flex items-center gap-2"><Compass size={14} className="text-clay-500" /> AI trip planning, with receipts</motion.p>
          <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.08, ease: [0.22, 1, 0.36, 1] }} className="mt-5 font-display text-[52px] font-medium leading-[0.98] tracking-[-0.02em] text-ink sm:text-[78px]">
            Plan the trip you'd <em className="relative whitespace-nowrap font-normal italic text-clay-600">actually<svg className="absolute -bottom-2 left-0 w-full text-clay-400" viewBox="0 0 200 10" fill="none" preserveAspectRatio="none" aria-hidden><path d="M2 7 C 50 1, 120 1, 198 6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg></em> take.
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.7 }} className="mt-7 max-w-xl text-[17.5px] leading-relaxed text-ink-muted">
            TripMind reads local guides, picks real places, checks the drive times and does the sums — then tells you honestly where the plan is tight. Change anything by simply asking.
          </motion.p>

          <motion.form initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.32, duration: 0.7 }} onSubmit={(e) => { e.preventDefault(); go(dest); }} className="mt-9 flex max-w-xl flex-col gap-3 rounded-[26px] border border-ink/10 bg-paper-50 p-2.5 shadow-lift sm:flex-row sm:items-center sm:rounded-full">
            <input value={dest} onChange={(e) => setDest(e.target.value)} placeholder="Where in India do you want to go?" aria-label="Destination" className="h-12 flex-1 rounded-full bg-transparent px-5 text-[16px] text-ink outline-none placeholder:text-ink-faint" maxLength={80} />
            <Button type="submit" size="lg" className="sm:shrink-0">Start planning <ArrowRight size={18} /></Button>
          </motion.form>

          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-6 flex flex-wrap items-center gap-2 text-[13px] text-ink-muted">
            <span>Popular:</span>
            {destinations.map((d) => (
              <button key={d.slug} onClick={() => go(d.name)} className="rounded-full border border-ink/15 px-3 py-1 font-medium text-ink-soft transition-colors hover:border-clay-400 hover:text-clay-700">{d.name}</button>
            ))}
          </motion.div>
        </div>

        <div className="flex justify-center lg:justify-end">
          <SampleTicket />
        </div>
      </div>
    </section>
  );
}
