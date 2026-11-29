"use client";

import { MapPin } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useAuth } from "@/lib/client/auth";
import { INDIA_PLACES, searchIndiaPlaces } from "@/lib/data/india-places";
import { cn } from "@/lib/cn";

export function DestinationSearch({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const { status } = useAuth();
  const [focus, setFocus] = useState(false);
  const listId = useId();
  const matches = useMemo(() => {
    const all = status?.curatedDestinations ?? [];
    const q = value.trim().toLowerCase();
    const curated = all
      .filter((d) => !q || d.name.toLowerCase().includes(q) || d.region.toLowerCase().includes(q))
      .map((d) => ({ slug: d.slug, name: d.name, region: d.region, tagline: d.tagline }));
    const taken = new Set(curated.map((c) => c.name.toLowerCase()));
    const india = (q ? searchIndiaPlaces(q, 8) : INDIA_PLACES.filter((_, i) => i % 9 === 0).slice(0, 6))
      .filter((p) => !taken.has(p.name.toLowerCase()))
      .map((p) => ({ slug: `in-${p.name}`, name: p.name, region: p.state, tagline: "" }));
    return [...curated, ...india].slice(0, q ? 9 : 15);
  }, [status, value]);

  return (
    <div className="relative">
      <div className="relative">
        <MapPin size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-clay-500" />
        <input
          className={cn("field pl-11", invalid && "border-clay-400")}
          placeholder="Anywhere in India — Udaipur, Hampi, Kasol…"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setTimeout(() => setFocus(false), 120)}
          aria-label="Destination"
          aria-autocomplete="list"
          aria-controls={listId}
          autoComplete="off"
          maxLength={80}
        />
      </div>
      {focus && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-ink/10 bg-paper-50 p-1.5 shadow-lift scroll-thin">
          {matches.map((d) => (
            <li key={d.slug} role="option" aria-selected={d.name === value}>
              <button type="button" className="flex w-full items-baseline justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-paper-200/70" onMouseDown={(e) => { e.preventDefault(); onChange(d.name); setFocus(false); }}>
                <span>
                  <span className="font-display text-[17px] font-medium text-ink">{d.name}</span>
                  <span className="ml-2 text-[12.5px] text-ink-muted">{d.region}</span>
                </span>
                <span className="hidden truncate text-[12px] italic text-ink-faint sm:block">{d.tagline}</span>
              </button>
            </li>
          ))}
          <li className="px-3 py-2 text-[11.5px] text-ink-faint">Any city or town in India works — just type its name{status?.features.google ? " (resolved with Google Places)." : " (places from OpenStreetMap)."}</li>
        </ul>
      )}
    </div>
  );
}
