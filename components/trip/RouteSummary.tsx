import { Bike, Bus, Car, Footprints } from "lucide-react";
import { formatDistance, formatDuration } from "@/lib/format";
import type { RouteLeg } from "@/types/trip";

const ICON = { cab: Car, "self-drive": Car, public: Bus, walk: Footprints } as const;

export function RouteSummary({ leg }: { leg: RouteLeg }) {
  const Icon = ICON[leg.mode] ?? Bike;
  return (
    <div className="my-1 flex items-center gap-3 pl-[11px] text-[12px] text-ink-muted" aria-label={`Travel: ${formatDuration(leg.durationMinutes)}, ${formatDistance(leg.distanceMeters)}`}>
      <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-paper-200 text-ink-soft"><Icon size={11} /></span>
      <span className="font-medium tabular-nums text-ink-soft">{formatDuration(leg.durationMinutes)}</span>
      <span aria-hidden>·</span>
      <span className="tabular-nums">{formatDistance(leg.distanceMeters)}</span>
      <span className="rounded-full border border-ink/10 px-2 py-px text-[10.5px] uppercase tracking-wider text-ink-faint" title={leg.source === "google" ? "Calculated with Google Routes" : "Straight-line estimate — real road time may differ"}>
        {leg.source === "google" ? "routed" : "estimate"}
      </span>
    </div>
  );
}
