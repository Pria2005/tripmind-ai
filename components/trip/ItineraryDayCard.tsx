"use client";

import { AnimatePresence } from "framer-motion";
import { CloudRain, Route as RouteIcon, Sun } from "lucide-react";
import { Fragment } from "react";
import { DAY_COLORS } from "@/lib/constants";
import { formatDateLong, formatDuration, formatMoney } from "@/lib/format";
import { dayTravelMinutes } from "@/lib/schedule";
import type { Currency, TripDay, WeatherDay } from "@/types/trip";
import { ActivityCard } from "./ActivityCard";
import { RouteSummary } from "./RouteSummary";

interface Props {
  day: TripDay;
  currency: Currency;
  weather?: WeatherDay;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMove: (dayNumber: number, index: number, dir: -1 | 1) => void;
  onRemove: (dayNumber: number, id: string) => void;
}

export function ItineraryDayCard({ day, currency, weather, selectedId, onSelect, onMove, onRemove }: Props) {
  const color = DAY_COLORS[(day.dayNumber - 1) % DAY_COLORS.length];
  const cost = day.activities.reduce((s, a) => s + a.estimatedCost, 0);
  const travel = dayTravelMinutes(day);
  return (
    <section id={`day-${day.dayNumber}`} className="scroll-mt-28" aria-labelledby={`day-h-${day.dayNumber}`}>
      <header className="ticket ticket-notch relative mb-4 overflow-hidden p-5 sm:p-6">
        <div className="absolute inset-y-0 left-0 w-1.5" style={{ background: color }} aria-hidden />
        <div className="flex flex-wrap items-start justify-between gap-4 pl-2">
          <div className="min-w-0">
            <p className="eyebrow" style={{ color }}>Day {day.dayNumber} · {formatDateLong(day.date)}</p>
            <h3 id={`day-h-${day.dayNumber}`} className="mt-1.5 font-display text-[28px] font-medium leading-tight text-ink">{day.title}</h3>
            {day.summary && <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-ink-muted">{day.summary}</p>}
          </div>
          <dl className="grid grid-cols-3 gap-x-5 text-right text-[12px] text-ink-muted sm:text-left">
            <div><dt>Stops</dt><dd className="font-display text-[20px] font-medium text-ink">{day.activities.length}</dd></div>
            <div><dt>On the road</dt><dd className="font-display text-[20px] font-medium text-ink">{travel ? formatDuration(travel) : "—"}</dd></div>
            <div><dt>Spend</dt><dd className="font-display text-[20px] font-medium text-ink">{formatMoney(cost, currency, { compact: true })}</dd></div>
          </dl>
        </div>
        {weather && (
          <p className="mt-4 flex items-center gap-2 pl-2 text-[12.5px] text-ink-muted">
            {(weather.rainChance ?? 0) >= 50 ? <CloudRain size={15} className="text-lake-500" /> : <Sun size={15} className="text-saffron-500" />}
            {Math.round(weather.minC)}–{Math.round(weather.maxC)}°C · {weather.summary}
            {weather.rainChance != null && <span className="text-ink-faint">· {Math.round(weather.rainChance)}% rain</span>}
          </p>
        )}
      </header>

      {day.activities.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink/25 p-8 text-center text-[14px] text-ink-muted"><RouteIcon className="mx-auto mb-2" size={20} />Nothing planned yet. Ask the assistant to add something.</p>
      ) : (
        <div className="space-y-0">
          <AnimatePresence initial={false} mode="popLayout">
            {day.activities.map((a, i) => (
              <Fragment key={a.id}>
                <ActivityCard
                  activity={a}
                  index={i}
                  total={day.activities.length}
                  color={color}
                  currency={currency}
                  selected={selectedId === a.id}
                  onSelect={() => onSelect(a.id)}
                  onMove={(dir) => onMove(day.dayNumber, i, dir)}
                  onRemove={() => onRemove(day.dayNumber, a.id)}
                />
                {i < day.activities.length - 1 && day.legs[i] && <RouteSummary leg={day.legs[i]} />}
              </Fragment>
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
