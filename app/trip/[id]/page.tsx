"use client";

import { Bookmark, BookmarkCheck, CalendarDays, Loader2, Printer, RefreshCw, Trash2, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BudgetBreakdown } from "@/components/trip/BudgetBreakdown";
import { ChatAssistant } from "@/components/trip/ChatAssistant";
import { ItineraryDayCard } from "@/components/trip/ItineraryDayCard";
import { ItineraryValidationAlert } from "@/components/trip/ItineraryValidationAlert";
import { SourcesList, StaysList } from "@/components/trip/StaysAndSources";
import { TravelMap } from "@/components/trip/TravelMap";
import { Topo } from "@/components/Topo";
import { Button, ButtonLink } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { loadChat, loadDraft, removeDraft, saveDraft } from "@/lib/client/storage";
import { cn } from "@/lib/cn";
import { DAY_COLORS } from "@/lib/constants";
import { formatDateRange, formatMoney } from "@/lib/format";
import type { ChatMessage, Trip } from "@/types/trip";

type Panel = "assistant" | "budget" | "stays" | "notes";
const PANELS: { id: Panel; label: string }[] = [
  { id: "assistant", label: "Assistant" },
  { id: "budget", label: "Budget" },
  { id: "stays", label: "Stays" },
  { id: "notes", label: "Tips & sources" },
];

export default function TripPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { ready } = useAuth();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [activeDay, setActiveDay] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>("assistant");
  const [busy, setBusy] = useState<"" | "recalc" | "save" | "regen">("");

  const version = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tripRef = useRef<Trip | null>(null);
  tripRef.current = trip;

  /* ───────── load ───────── */
  useEffect(() => {
    if (!ready) return;
    let dead = false;
    const draft = loadDraft(id);
    if (draft) {
      setTrip(draft);
      setMessages(loadChat(id));
      setState("ready");
    }
    apiFetch<{ trip: Trip; messages: ChatMessage[] }>(`/api/trips/${encodeURIComponent(id)}`)
      .then((r) => {
        if (dead) return;
        setTrip(r.trip);
        setMessages(r.messages.length ? r.messages : loadChat(id));
        setState("ready");
      })
      .catch((e) => {
        if (dead) return;
        if (!draft) {
          if (e instanceof ClientApiError && e.status !== 404) toast.push({ tone: "error", title: "Couldn't load this trip", body: e.message });
          setState("missing");
        }
      });
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ready]);

  /* ───────── persistence ───────── */
  const persist = useCallback(async (t: Trip) => {
    saveDraft(t);
    if (t.status !== "saved") return;
    try {
      const r = await apiFetch<{ trip: Trip }>(`/api/trips/${encodeURIComponent(t.id)}`, { method: "PATCH", body: JSON.stringify({ trip: t }) });
      void r;
    } catch (e) {
      toast.push({ tone: "error", title: "Couldn't sync your changes", body: e instanceof ClientApiError ? e.message : undefined });
    }
  }, [toast]);

  /** Apply a finished trip (from chat / recalculation) */
  const commit = useCallback((next: Trip) => {
    version.current++;
    setTrip(next);
    void persist(next);
  }, [persist]);

  /** Apply a manual edit, then re-run schedule / routes / budget / validation on the server. */
  const edit = useCallback((draft: Trip) => {
    const v = ++version.current;
    setTrip(draft);
    saveDraft(draft);
    setBusy("recalc");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const { trip: fresh } = await apiFetch<{ trip: Trip }>("/api/trips/recalculate", { method: "POST", body: JSON.stringify({ trip: draft }) });
        if (v !== version.current) return; // a newer edit superseded this one
        setTrip(fresh);
        void persist(fresh);
      } catch (e) {
        toast.push({ tone: "error", title: "Couldn't recalculate the plan", body: e instanceof ClientApiError ? e.message : undefined });
        void persist(draft);
      } finally {
        if (v === version.current) setBusy("");
      }
    }, 450);
  }, [persist, toast]);

  const onMove = (dayNumber: number, index: number, dir: -1 | 1) => {
    const t = tripRef.current;
    if (!t) return;
    const days = t.days.map((d) => {
      if (d.dayNumber !== dayNumber) return d;
      const acts = [...d.activities];
      const j = index + dir;
      if (j < 0 || j >= acts.length) return d;
      [acts[index], acts[j]] = [acts[j], acts[index]];
      return { ...d, activities: acts };
    });
    edit({ ...t, days });
  };

  const onRemove = (dayNumber: number, activityId: string) => {
    const t = tripRef.current;
    if (!t) return;
    const days = t.days.map((d) => (d.dayNumber === dayNumber ? { ...d, activities: d.activities.filter((a) => a.id !== activityId) } : d));
    if (selectedId === activityId) setSelectedId(null);
    edit({ ...t, days });
    toast.push({ tone: "info", title: "Stop removed", body: "Travel times and budget were recalculated." });
  };

  const rePlan = async () => {
    if (!trip) return;
    setBusy("regen");
    try {
      const { trip: fresh } = await apiFetch<{ trip: Trip }>("/api/trips/recalculate", { method: "POST", body: JSON.stringify({ trip, selfCorrect: true }) });
      commit(fresh);
      toast.push({ tone: "success", title: "Plan re-checked", body: "Applied automatic fixes where possible." });
    } catch (e) {
      toast.push({ tone: "error", title: "Couldn't re-check the plan", body: e instanceof ClientApiError ? e.message : undefined });
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    if (!trip) return;
    setBusy("save");
    try {
      const { trip: saved } = await apiFetch<{ trip: Trip }>("/api/trips", { method: "POST", body: JSON.stringify({ trip }) });
      setTrip(saved);
      saveDraft(saved);
      toast.push({ tone: "success", title: "Trip saved", body: "Find it any time under Saved trips." });
    } catch (e) {
      toast.push({ tone: "error", title: "Couldn't save the trip", body: e instanceof ClientApiError ? e.message : undefined });
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (!trip) return;
    if (!window.confirm("Delete this trip permanently? This also removes its chat history.")) return;
    try {
      if (trip.status === "saved") await apiFetch(`/api/trips/${encodeURIComponent(trip.id)}`, { method: "DELETE" });
      removeDraft(trip.id);
      router.push("/dashboard");
    } catch (e) {
      toast.push({ tone: "error", title: "Couldn't delete the trip", body: e instanceof ClientApiError ? e.message : undefined });
    }
  };

  const rename = (title: string) => {
    const t = tripRef.current;
    const clean = title.trim().slice(0, 120);
    if (!t || !clean || clean === t.title) return;
    commit({ ...t, title: clean });
  };

  const jumpToDay = (n: number) => {
    setActiveDay(0);
    requestAnimationFrame(() => document.getElementById(`day-${n}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const shownDays = useMemo(() => (trip ? (activeDay === 0 ? trip.days : trip.days.filter((d) => d.dayNumber === activeDay)) : []), [trip, activeDay]);

  if (state === "loading") {
    return (
      <div className="container-page grid min-h-[60vh] place-items-center py-24 text-ink-muted">
        <div className="flex items-center gap-3"><Loader2 className="animate-spin" size={20} /> Opening your itinerary…</div>
      </div>
    );
  }
  if (state === "missing" || !trip) {
    return (
      <div className="container-page grid min-h-[60vh] place-items-center py-24 text-center">
        <div>
          <p className="eyebrow">Not found</p>
          <h1 className="mt-3 font-display text-[40px] font-medium">We couldn't find that trip.</h1>
          <p className="mx-auto mt-3 max-w-md text-ink-muted">It may have been deleted, or it was created in a different browser. Drafts are kept only on the device that created them until you save.</p>
          <div className="mt-8 flex justify-center gap-3"><ButtonLink href="/planner">Plan a new trip</ButtonLink><ButtonLink href="/dashboard" variant="secondary">Saved trips</ButtonLink></div>
        </div>
      </div>
    );
  }

  const nights = trip.days.length;
  const saved = trip.status === "saved";

  return (
    <>
      <div className="relative overflow-hidden border-b border-ink/10">
        <Topo seed={trip.title.length + 3} rings={11} size={700} className="pointer-events-none absolute -right-32 -top-48 h-[520px] w-[520px] text-moss-700/15" />
        <div className="container-page relative py-10 sm:py-14">
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-muted">
            <Link href="/dashboard" className="hover:text-ink">Trips</Link><span>/</span><span>{trip.destination.name}{trip.destination.region ? `, ${trip.destination.region}` : ""}</span>
            <span className={cn("ml-2 rounded-full px-2.5 py-0.5 text-[11px] font-semibold", saved ? "bg-moss-100 text-moss-800" : "bg-saffron-100 text-saffron-800")}>{saved ? "Saved" : "Draft — not saved yet"}</span>
          </div>
          <input
            key={trip.title}
            defaultValue={trip.title}
            onBlur={(e) => rename(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            aria-label="Trip title"
            className="mt-3 w-full max-w-4xl rounded-lg bg-transparent font-display text-[38px] font-medium leading-[1.05] tracking-tight text-ink outline-none transition focus:bg-paper-50/70 focus:ring-4 focus:ring-moss-500/15 sm:text-[56px]"
          />
          <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-ink-muted">{trip.overview}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13.5px] text-ink-soft">
            <span className="inline-flex items-center gap-2"><CalendarDays size={16} className="text-clay-500" />{formatDateRange(trip.request.startDate, trip.request.endDate)} · {nights} day{nights > 1 ? "s" : ""}</span>
            <span className="inline-flex items-center gap-2"><Users size={16} className="text-clay-500" />{trip.request.travelers} traveller{trip.request.travelers > 1 ? "s" : ""}</span>
            <span className="inline-flex items-center gap-2"><Wallet size={16} className="text-clay-500" />≈ {formatMoney(trip.budget.total, trip.budget.currency)} of {formatMoney(trip.budget.budget, trip.budget.currency)}</span>
          </div>
          {trip.bestTimeNote && <p className="mt-3 max-w-2xl text-[13px] italic text-ink-muted">{trip.bestTimeNote}</p>}
          <div className="no-print mt-7 flex flex-wrap items-center gap-2.5">
            {!saved && <Button onClick={save} disabled={busy === "save"}>{busy === "save" ? <Loader2 size={16} className="animate-spin" /> : <Bookmark size={16} />} Save trip</Button>}
            {saved && <span className="inline-flex h-11 items-center gap-2 rounded-full bg-moss-100 px-5 text-[14px] font-semibold text-moss-800"><BookmarkCheck size={16} /> Saved</span>}
            <Button variant="secondary" onClick={rePlan} disabled={busy !== ""}><RefreshCw size={15} className={busy === "regen" ? "animate-spin" : ""} /> Re-check plan</Button>
            <Button variant="secondary" onClick={() => window.print()}><Printer size={15} /> Print</Button>
            <Button variant="ghost" onClick={remove} aria-label="Delete trip"><Trash2 size={15} /> Delete</Button>
            {busy === "recalc" && <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-muted"><Loader2 size={14} className="animate-spin" /> Recalculating…</span>}
          </div>
        </div>
      </div>

      <div className="container-page grid gap-8 py-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] xl:gap-12">
        {/* ───────── left: itinerary ───────── */}
        <div className="min-w-0">
          <ItineraryValidationAlert report={trip.validation} onJump={jumpToDay} />

          <div className="no-print sticky top-[68px] z-30 -mx-4 mt-6 overflow-x-auto bg-paper/90 px-4 py-3 backdrop-blur scroll-thin sm:mx-0 sm:rounded-full sm:px-2" role="tablist" aria-label="Days">
            <div className="flex w-max gap-2">
              {[{ n: 0, label: "All days" }, ...trip.days.map((d) => ({ n: d.dayNumber, label: `Day ${d.dayNumber}` }))].map((t) => (
                <button key={t.n} role="tab" aria-selected={activeDay === t.n} onClick={() => setActiveDay(t.n)} className={cn("flex items-center gap-2 rounded-full border px-4 py-2 text-[13.5px] font-semibold transition-colors", activeDay === t.n ? "border-ink bg-ink text-paper-50" : "border-ink/15 bg-paper-50 text-ink-soft hover:border-ink/40")}>
                  {t.n > 0 && <span className="h-2 w-2 rounded-full" style={{ background: DAY_COLORS[(t.n - 1) % DAY_COLORS.length] }} />}
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 space-y-12">
            {shownDays.map((d) => (
              <ItineraryDayCard key={d.dayNumber} day={d} currency={trip.budget.currency} weather={trip.weather.find((w) => w.date === d.date)} selectedId={selectedId} onSelect={setSelectedId} onMove={onMove} onRemove={onRemove} />
            ))}
          </div>

          <p className="mt-10 rounded-2xl bg-paper-200/60 p-4 text-[12.5px] leading-relaxed text-ink-muted">
            Costs, opening hours and travel times are estimates{trip.meta.routesProvider === "estimate" ? " (routes are straight-line estimates scaled for roads)" : ""}. Confirm with each venue before you go. Generated by {trip.meta.engine === "openai" ? `${trip.meta.model ?? "an AI model"}` : "the built-in planner"} using {trip.meta.placesProvider === "google" ? "Google Places" : trip.meta.placesProvider === "osm" ? "OpenStreetMap places" : "curated local places"} and {trip.meta.ragMode === "supabase-pgvector" ? "a pgvector" : "a local"} knowledge index.
          </p>
        </div>

        {/* ───────── right: map + panels ───────── */}
        <aside className="no-print scroll-thin min-w-0 space-y-5 lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-100px)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <div className="overflow-hidden rounded-3xl border border-ink/10 shadow-card">
            <TravelMap trip={trip} activeDay={activeDay} selectedId={selectedId} onSelect={setSelectedId} className="h-[320px] w-full lg:h-[300px] xl:h-[340px]" />
          </div>

          <div className="rounded-3xl border border-ink/10 bg-paper-50/80 p-5 shadow-card sm:p-6">
            <div className="scroll-thin -mx-1 flex gap-1 overflow-x-auto border-b border-ink/10 pb-3" role="tablist" aria-label="Trip panels">
              {PANELS.map((p) => (
                <button key={p.id} role="tab" aria-selected={panel === p.id} onClick={() => setPanel(p.id)} className={cn("whitespace-nowrap rounded-full px-4 py-2 text-[13.5px] font-semibold transition-colors", panel === p.id ? "bg-moss-700 text-paper-50" : "text-ink-muted hover:bg-ink/5 hover:text-ink")}>{p.label}</button>
              ))}
            </div>
            <div className="pt-5">
              {panel === "assistant" && <ChatAssistant trip={trip} initialMessages={messages} onTripChange={commit} />}
              {panel === "budget" && <BudgetBreakdown budget={trip.budget} />}
              {panel === "stays" && <StaysList stays={trip.stays} currency={trip.budget.currency} nights={nights} />}
              {panel === "notes" && <SourcesList sources={trip.sources} tips={trip.tips} />}
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
