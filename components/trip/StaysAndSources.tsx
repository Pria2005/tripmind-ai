import { BedDouble, BookOpenText, ExternalLink, Star } from "lucide-react";
import { ACCOMMODATION_TIERS } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import type { Currency, KnowledgeRef, StaySuggestion } from "@/types/trip";

export function StaysList({ stays, currency, nights }: { stays: StaySuggestion[]; currency: Currency; nights: number }) {
  if (!stays.length) return <p className="text-[14px] text-ink-muted">No stay suggestions for this destination yet.</p>;
  return (
    <ul className="space-y-3">
      {stays.map((s) => (
        <li key={s.id} className="rounded-2xl border border-ink/10 bg-paper-50 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-display text-[18px] font-medium leading-tight text-ink"><BedDouble size={16} className="shrink-0 text-lake-500" />{s.name}</p>
              <p className="mt-1 text-[12.5px] text-ink-muted">
                {ACCOMMODATION_TIERS.find((t) => t.id === s.tier)?.label}{s.area ? ` · ${s.area}` : ""}
                {s.rating ? <span className="ml-2 inline-flex items-center gap-0.5"><Star size={12} className="fill-saffron-400 text-saffron-400" />{s.rating.toFixed(1)}</span> : null}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-display text-[18px] font-medium tabular-nums">{formatMoney(s.pricePerNight, currency)}</p>
              <p className="text-[11px] text-ink-faint">/ night · est.</p>
            </div>
          </div>
          {s.note && <p className="mt-2 text-[13px] leading-snug text-ink-soft">{s.note}</p>}
          <div className="mt-2 flex items-center justify-between text-[12px] text-ink-faint">
            <span>≈ {formatMoney(s.pricePerNight * Math.max(1, nights - 1), currency)} for {Math.max(1, nights - 1)} night{nights - 1 === 1 ? "" : "s"}, per room</span>
            {s.mapsUrl && <a href={s.mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-lake-600 hover:underline">Maps <ExternalLink size={12} /></a>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function SourcesList({ sources, tips }: { sources: KnowledgeRef[]; tips: string[] }) {
  return (
    <div className="space-y-6">
      {tips.length > 0 && (
        <div>
          <p className="eyebrow">Local tips</p>
          <ul className="mt-3 space-y-2.5 text-[14px] leading-relaxed text-ink-soft">
            {tips.map((t, i) => <li key={i} className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-clay-400" />{t}</li>)}
          </ul>
        </div>
      )}
      <div>
        <p className="eyebrow">Grounded in</p>
        {sources.length === 0 ? (
          <p className="mt-3 text-[14px] text-ink-muted">No guide excerpts were used for this plan.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {sources.map((s) => (
              <li key={s.id} className="rounded-xl border border-ink/10 bg-paper-50 p-3.5">
                <p className="flex items-center gap-2 text-[13.5px] font-semibold text-ink"><BookOpenText size={14} className="text-moss-600" />{s.title}</p>
                <p className="mt-1.5 text-[13px] leading-snug text-ink-muted">{s.snippet}</p>
                <p className="mt-1.5 text-[11px] text-ink-faint">{s.source}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
