"use client";

import { Loader2, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SavedTripCard, type CardData } from "@/components/dashboard/SavedTripCard";
import { Topo } from "@/components/Topo";
import { ButtonLink } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { listDrafts, removeDraft } from "@/lib/client/storage";
import type { Trip } from "@/types/trip";

const fromTrip = (t: Trip): CardData => ({
  id: t.id,
  title: t.title,
  destination: t.destination.name,
  startDate: t.request.startDate,
  endDate: t.request.endDate,
  travelers: t.request.travelers,
  budget: t.request.budget,
  total: t.budget.total,
  currency: t.budget.currency,
  stops: t.days.reduce((s, d) => s + d.activities.filter((a) => a.category !== "food" && a.category !== "cafe").length, 0),
  status: t.status,
  updatedAt: t.updatedAt,
});

export default function DashboardPage() {
  const { ready, authEnabled, user } = useAuth();
  const toast = useToast();
  const [saved, setSaved] = useState<CardData[]>([]);
  const [drafts, setDrafts] = useState<CardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsLogin, setNeedsLogin] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiFetch<{ trips: (CardData & { destination: string })[] }>("/api/trips");
      setSaved(r.trips);
      setNeedsLogin(false);
      const ids = new Set(r.trips.map((t) => t.id));
      setDrafts(listDrafts().filter((t) => t.status === "draft" && !ids.has(t.id)).map(fromTrip).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    } catch (e) {
      if (e instanceof ClientApiError && e.status === 401) setNeedsLogin(true);
      else toast.push({ tone: "error", title: "Couldn't load your trips", body: e instanceof ClientApiError ? e.message : undefined });
      setDrafts(listDrafts().filter((t) => t.status === "draft").map(fromTrip));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, user?.id, load]);

  async function onDelete(t: CardData) {
    if (!window.confirm(`Delete “${t.title}”? This can't be undone.`)) return;
    try {
      if (t.status === "saved") await apiFetch(`/api/trips/${encodeURIComponent(t.id)}`, { method: "DELETE" });
      removeDraft(t.id);
      setSaved((s) => s.filter((x) => x.id !== t.id));
      setDrafts((s) => s.filter((x) => x.id !== t.id));
      toast.push({ tone: "success", title: "Trip deleted" });
    } catch (e) {
      toast.push({ tone: "error", title: "Couldn't delete the trip", body: e instanceof ClientApiError ? e.message : undefined });
    }
  }

  return (
    <>
      <div className="relative overflow-hidden border-b border-ink/10">
        <Topo seed={44} rings={12} size={700} className="pointer-events-none absolute -left-40 -top-52 h-[540px] w-[540px] text-clay-500/15" />
        <div className="container-page relative flex flex-wrap items-end justify-between gap-6 py-14">
          <div>
            <p className="eyebrow">Your trips</p>
            <h1 className="mt-3 font-display text-[44px] font-medium leading-none text-ink sm:text-[60px]">The travel drawer.</h1>
          </div>
          <ButtonLink href="/planner"><Plus size={16} /> New trip</ButtonLink>
        </div>
      </div>

      <div className="container-page py-12">
        {loading || !ready ? (
          <div className="flex items-center gap-3 py-20 text-ink-muted"><Loader2 className="animate-spin" size={18} /> Loading your trips…</div>
        ) : needsLogin ? (
          <div className="mx-auto max-w-md py-16 text-center">
            <h2 className="font-display text-[30px] font-medium">Sign in to see your saved trips</h2>
            <p className="mt-3 text-ink-muted">Saved trips live in your account so they follow you across devices.</p>
            <ButtonLink href="/login" className="mt-6">Sign in</ButtonLink>
          </div>
        ) : saved.length === 0 && drafts.length === 0 ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-dashed border-ink/25 px-8 py-16 text-center">
            <h2 className="font-display text-[30px] font-medium">Nothing here yet.</h2>
            <p className="mt-3 text-ink-muted">Plan your first trip and save it — it'll show up here, ready to tweak whenever you are.</p>
            <ButtonLink href="/planner" className="mt-7">Plan a trip</ButtonLink>
          </div>
        ) : (
          <div className="space-y-14">
            {saved.length > 0 && (
              <section aria-labelledby="saved-h">
                <h2 id="saved-h" className="eyebrow mb-6">Saved · {saved.length}</h2>
                <ul className="grid gap-7 sm:grid-cols-2 xl:grid-cols-3">{saved.map((t, i) => <SavedTripCard key={t.id} trip={t} index={i} onDelete={onDelete} />)}</ul>
              </section>
            )}
            {drafts.length > 0 && (
              <section aria-labelledby="draft-h">
                <h2 id="draft-h" className="eyebrow mb-1">Drafts on this device · {drafts.length}</h2>
                <p className="mb-6 text-[13px] text-ink-muted">Not saved to your account yet. Open one and press “Save trip” to keep it.</p>
                <ul className="grid gap-7 sm:grid-cols-2 xl:grid-cols-3">{drafts.map((t, i) => <SavedTripCard key={t.id} trip={t} index={i} onDelete={onDelete} />)}</ul>
              </section>
            )}
          </div>
        )}
        {authEnabled && !user && !needsLogin && <p className="mt-12 text-center text-[13px] text-ink-muted"><Link href="/login" className="font-semibold text-clay-600 hover:underline">Sign in</Link> to keep trips across devices.</p>}
      </div>
    </>
  );
}
