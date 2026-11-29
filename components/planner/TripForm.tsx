"use client";

import { Minus, Plus, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { ACCOMMODATION_TIERS, CURRENCIES, FOOD_PREFERENCES, MAX_TRAVELERS, MAX_TRIP_DAYS, TRANSPORT_MODES, TRAVEL_STYLES } from "@/lib/constants";
import { cn } from "@/lib/cn";
import { formatMoney, addDays, todayISO } from "@/lib/format";
import { daysBetween } from "@/lib/schemas";
import type { TripRequest } from "@/types/trip";
import { Button } from "../ui/Button";
import { DestinationSearch } from "./DestinationSearch";
import { InterestSelector } from "./InterestSelector";

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <span className="text-[13px] font-semibold text-ink">{children}</span>
      {hint && <span className="text-[12px] text-ink-faint">{hint}</span>}
    </div>
  );
}

function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string; hint?: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)} className={cn("rounded-2xl border px-3.5 py-3 text-left transition-all", on ? "border-moss-700 bg-moss-700 text-paper-50 shadow-[0_8px_18px_-12px_rgba(39,61,39,.9)]" : "border-ink/15 bg-paper-50 hover:border-ink/35")}>
            <span className="block text-[14px] font-semibold">{o.label}</span>
            {o.hint && <span className={cn("mt-0.5 block text-[11.5px] leading-snug", on ? "text-paper-200" : "text-ink-muted")}>{o.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function TripForm({ initial, onSubmit, busy }: { initial: TripRequest; onSubmit: (r: TripRequest) => void; busy: boolean }) {
  const [r, setR] = useState<TripRequest>(initial);
  const [touched, setTouched] = useState(false);
  const set = <K extends keyof TripRequest>(k: K, v: TripRequest[K]) => setR((cur) => ({ ...cur, [k]: v }));

  const nights = daysBetween(r.startDate, r.endDate);
  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (r.destination.trim().length < 2) e.destination = "Tell us where you're headed.";
    if (!(nights >= 1)) e.endDate = "End date must be on or after the start date.";
    else if (nights > MAX_TRIP_DAYS) e.endDate = `Trips are limited to ${MAX_TRIP_DAYS} days.`;
    if (!(r.budget >= 500)) e.budget = "Enter a budget of at least 500.";
    return e;
  }, [r.destination, r.budget, nights]);

  const perPersonPerDay = nights >= 1 && r.travelers >= 1 ? r.budget / r.travelers / nights : 0;

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length) return;
    onSubmit({ ...r, destination: r.destination.trim(), notes: r.notes?.trim() || undefined });
  };

  return (
    <form onSubmit={submit} className="space-y-9" noValidate>
      <section>
        <Label>Destination</Label>
        <DestinationSearch value={r.destination} onChange={(v) => set("destination", v)} invalid={touched && !!errors.destination} />
        {touched && errors.destination && <p className="mt-1.5 text-[12.5px] text-clay-600">{errors.destination}</p>}
      </section>

      <section className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label>Start date</Label>
          <input type="date" className="field" min={todayISO()} value={r.startDate} onChange={(e) => {
            const s = e.target.value;
            setR((c) => ({ ...c, startDate: s, endDate: c.endDate < s ? addDays(s, 2) : c.endDate }));
          }} />
        </div>
        <div>
          <Label hint={nights >= 1 ? `${nights} day${nights > 1 ? "s" : ""}` : undefined}>End date</Label>
          <input type="date" className="field" min={r.startDate} value={r.endDate} onChange={(e) => set("endDate", e.target.value)} />
          {touched && errors.endDate && <p className="mt-1.5 text-[12.5px] text-clay-600">{errors.endDate}</p>}
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-[1fr_1.6fr]">
        <div>
          <Label>Travellers</Label>
          <div className="flex h-12 items-center justify-between rounded-2xl border border-ink/15 bg-paper-50 px-2">
            <button type="button" className="grid h-9 w-9 place-items-center rounded-full hover:bg-ink/5 disabled:opacity-30" onClick={() => set("travelers", Math.max(1, r.travelers - 1))} disabled={r.travelers <= 1} aria-label="Fewer travellers"><Minus size={16} /></button>
            <span className="font-display text-[22px] font-medium tabular-nums" aria-live="polite">{r.travelers}</span>
            <button type="button" className="grid h-9 w-9 place-items-center rounded-full hover:bg-ink/5 disabled:opacity-30" onClick={() => set("travelers", Math.min(MAX_TRAVELERS, r.travelers + 1))} disabled={r.travelers >= MAX_TRAVELERS} aria-label="More travellers"><Plus size={16} /></button>
          </div>
        </div>
        <div>
          <Label hint={perPersonPerDay ? `≈ ${formatMoney(perPersonPerDay, r.currency)} / person / day` : undefined}>Total budget (whole group)</Label>
          <div className="flex gap-2">
            <select className="field w-[96px] shrink-0 px-3" value={r.currency} onChange={(e) => set("currency", e.target.value as TripRequest["currency"])} aria-label="Currency">
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
            <input type="number" inputMode="numeric" min={500} step={500} className="field" value={Number.isFinite(r.budget) ? r.budget : ""} onChange={(e) => set("budget", Number(e.target.value))} aria-label="Total budget" />
          </div>
          {touched && errors.budget && <p className="mt-1.5 text-[12.5px] text-clay-600">{errors.budget}</p>}
        </div>
      </section>

      <section>
        <Label>What do you love?</Label>
        <InterestSelector value={r.interests} onChange={(v) => set("interests", v)} />
      </section>

      <section>
        <Label>Pace</Label>
        <Segmented label="Pace" options={TRAVEL_STYLES} value={r.travelStyle} onChange={(v) => set("travelStyle", v)} />
      </section>

      <section>
        <Label>Getting around</Label>
        <Segmented label="Transport" options={TRANSPORT_MODES} value={r.transport} onChange={(v) => set("transport", v)} />
      </section>

      <section>
        <Label>Where you'll stay</Label>
        <Segmented label="Accommodation" options={ACCOMMODATION_TIERS} value={r.accommodation} onChange={(v) => set("accommodation", v)} />
      </section>

      <section>
        <Label>Food</Label>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Food preference">
          {FOOD_PREFERENCES.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={r.foodPreference === f.id} onClick={() => set("foodPreference", f.id)} className={cn("rounded-full border px-4 py-2 text-[13.5px] font-medium transition-colors", r.foodPreference === f.id ? "border-moss-700 bg-moss-700 text-paper-50" : "border-ink/15 bg-paper-50 text-ink-soft hover:border-ink/35")}>
              {f.label}
            </button>
          ))}
        </div>
      </section>

      <section>
        <Label hint="optional">Anything else we should know?</Label>
        <textarea className="field min-h-[96px] resize-y py-3" maxLength={600} placeholder="Travelling with parents, early riser, avoid long drives, want a coffee-estate stay…" value={r.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
      </section>

      <div className="flex flex-col items-start gap-3 border-t border-dashed border-ink/20 pt-7 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xs text-[12.5px] leading-relaxed text-ink-muted">Costs and opening hours in your plan are estimates. You can edit anything afterwards, or just ask the assistant.</p>
        <Button type="submit" size="lg" disabled={busy}>
          <Sparkles size={18} /> {busy ? "Planning…" : "Plan my trip"}
        </Button>
      </div>
    </form>
  );
}
