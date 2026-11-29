"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { GeneratingOverlay } from "@/components/planner/GeneratingOverlay";
import { TripForm } from "@/components/planner/TripForm";
import { Topo } from "@/components/Topo";
import { useToast } from "@/components/ui/Toast";
import { DEFAULT_REQUEST } from "@/lib/constants";
import { ClientApiError, generateTripStream } from "@/lib/client/api";
import { loadLastRequest, saveDraft, saveLastRequest } from "@/lib/client/storage";
import { addDays } from "@/lib/format";
import type { GenerationProgress, TripRequest } from "@/types/trip";

function defaults(destination?: string | null): TripRequest {
  const start = addDays(new Date().toISOString().slice(0, 10), 14);
  return { ...DEFAULT_REQUEST, destination: destination ?? "", startDate: start, endDate: addDays(start, 2) };
}

function PlannerInner() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [initial, setInitial] = useState<TripRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<GenerationProgress["stage"] | null>(null);
  const [message, setMessage] = useState("");
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const dest = params.get("destination");
    const last = loadLastRequest<TripRequest>();
    const base = defaults(dest);
    const today = new Date().toISOString().slice(0, 10);
    const datesStillValid = !!last && last.startDate >= today;
    const merged: TripRequest = last
      ? { ...base, ...last, startDate: datesStillValid ? last.startDate : base.startDate, endDate: datesStillValid ? last.endDate : base.endDate }
      : base;
    setInitial(dest ? { ...merged, destination: dest } : merged);
  }, [params]);

  async function onSubmit(req: TripRequest) {
    saveLastRequest(req);
    setBusy(true);
    setStage("validating");
    setMessage("");
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      const trip = await generateTripStream(req, (p) => { setStage(p.stage); setMessage(p.message); }, ctl.signal);
      saveDraft(trip);
      router.push(`/trip/${trip.id}`);
    } catch (e) {
      if ((e as Error).name === "AbortError") { setBusy(false); return; }
      const msg = e instanceof ClientApiError ? e.message : "Something went wrong while planning. Please try again.";
      toast.push({ tone: "error", title: "Couldn't build the itinerary", body: msg });
      setBusy(false);
    }
  }

  return (
    <>
      <div className="relative overflow-hidden border-b border-ink/10">
        <Topo seed={5} rings={12} size={700} className="pointer-events-none absolute -right-40 -top-40 h-[560px] w-[560px] text-moss-700/15" />
        <div className="container-page relative py-14 sm:py-20">
          <p className="eyebrow">New trip</p>
          <h1 className="mt-3 max-w-2xl font-display text-[44px] font-medium leading-[1.02] tracking-tight text-ink sm:text-[64px]">Tell us how you like to travel.</h1>
          <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-muted">A few honest answers beat a long wish-list. We'll build a day-by-day plan around real places, realistic drive times and your budget.</p>
        </div>
      </div>
      <div className="container-page py-12">
        <div className="mx-auto max-w-3xl rounded-[28px] border border-ink/10 bg-paper-50/70 p-6 shadow-card sm:p-10">
          {initial ? <TripForm initial={initial} onSubmit={onSubmit} busy={busy} /> : <div className="h-96 animate-pulse rounded-2xl bg-paper-200/60" />}
        </div>
      </div>
      <GeneratingOverlay open={busy} current={stage} message={message} destination={initial?.destination ?? ""} onCancel={() => { abort.current?.abort(); setBusy(false); }} />
    </>
  );
}

export default function PlannerPage() {
  return (
    <Suspense fallback={null}>
      <PlannerInner />
    </Suspense>
  );
}
