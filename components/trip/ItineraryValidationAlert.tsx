"use client";

import { AlertOctagon, AlertTriangle, CheckCircle2, Info, Wand2 } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import type { IssueSeverity, ValidationReport } from "@/types/trip";

const ICON = { error: AlertOctagon, warning: AlertTriangle, info: Info } as const;
const TONE: Record<IssueSeverity, string> = {
  error: "text-clay-600",
  warning: "text-saffron-700",
  info: "text-lake-600",
};

export function ItineraryValidationAlert({ report, onJump }: { report: ValidationReport; onJump?: (dayNumber: number) => void }) {
  const [open, setOpen] = useState(false);
  const real = report.issues.filter((i) => i.severity !== "info");
  const infos = report.issues.filter((i) => i.severity === "info");
  const clean = real.length === 0;
  return (
    <div className={cn("rounded-2xl border p-4 sm:p-5", clean ? "border-moss-300/60 bg-moss-50" : real.some((i) => i.severity === "error") ? "border-clay-300 bg-clay-50" : "border-saffron-300 bg-saffron-50")}>
      <div className="flex items-start gap-3">
        {clean ? <CheckCircle2 className="mt-0.5 shrink-0 text-moss-600" size={20} /> : <AlertTriangle className="mt-0.5 shrink-0 text-clay-600" size={20} />}
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-ink">{clean ? "Plan checks passed" : `${real.length} thing${real.length > 1 ? "s" : ""} worth a look`}</p>
          <p className="mt-0.5 text-[13px] text-ink-muted">{clean ? "Schedule, travel time, duplicates and budget all look sensible." : "We checked the plan and flagged what we couldn't fully fix."}</p>
        </div>
      </div>

      {real.length > 0 && (
        <ul className="mt-3.5 space-y-2.5">
          {real.map((i, k) => {
            const Icon = ICON[i.severity];
            return (
              <li key={k} className="flex gap-2.5 text-[13.5px] leading-snug text-ink-soft">
                <Icon size={16} className={cn("mt-0.5 shrink-0", TONE[i.severity])} />
                <span>
                  {i.message}
                  {i.dayNumber && onJump && (
                    <button className="ml-2 font-semibold text-lake-600 underline-offset-2 hover:underline" onClick={() => onJump(i.dayNumber!)}>Go to day {i.dayNumber}</button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {(report.revisions.length > 0 || infos.length > 0) && (
        <div className="mt-3.5">
          <button className="text-[12.5px] font-semibold text-ink-soft underline-offset-2 hover:underline" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? "Hide details" : `Show details (${report.revisions.length} auto-fix${report.revisions.length === 1 ? "" : "es"}${infos.length ? `, ${infos.length} note${infos.length > 1 ? "s" : ""}` : ""})`}
          </button>
          {open && (
            <div className="mt-2.5 space-y-3 text-[13px] text-ink-muted">
              {report.revisions.length > 0 && (
                <div>
                  <p className="mb-1 flex items-center gap-1.5 font-semibold text-ink-soft"><Wand2 size={13} /> Adjusted automatically</p>
                  <ul className="list-disc space-y-1 pl-5">{report.revisions.map((r, i) => <li key={i}>{r}</li>)}</ul>
                </div>
              )}
              {infos.length > 0 && (
                <ul className="list-disc space-y-1 pl-5">{infos.map((r, i) => <li key={i}>{r.message}</li>)}</ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
