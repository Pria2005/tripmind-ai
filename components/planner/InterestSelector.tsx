"use client";

import { Check } from "lucide-react";
import { INTERESTS } from "@/lib/constants";
import { cn } from "@/lib/cn";

export function InterestSelector({ value, onChange, max = 8 }: { value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const toggle = (id: string) => {
    if (value.includes(id)) onChange(value.filter((x) => x !== id));
    else if (value.length < max) onChange([...value, id]);
  };
  return (
    <div role="group" aria-label="Interests" className="flex flex-wrap gap-2">
      {INTERESTS.map((i) => {
        const on = value.includes(i.id);
        return (
          <button
            key={i.id}
            type="button"
            onClick={() => toggle(i.id)}
            aria-pressed={on}
            title={i.hint}
            className={cn(
              "group inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13.5px] font-medium transition-all duration-200",
              on ? "border-moss-700 bg-moss-700 text-paper-50 shadow-[0_6px_14px_-8px_rgba(39,61,39,.9)]" : "border-ink/15 bg-paper-50 text-ink-soft hover:border-ink/35 hover:text-ink"
            )}
          >
            {on && <Check size={14} strokeWidth={3} />}
            {i.label}
          </button>
        );
      })}
      <p className="basis-full text-[12px] text-ink-faint">
        {value.length}/{max} chosen — the more specific you are, the less generic the plan.
      </p>
    </div>
  );
}
