"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="container-page grid min-h-[60vh] place-items-center py-24 text-center">
      <div>
        <p className="eyebrow">Something snapped</p>
        <h1 className="mt-3 font-display text-[44px] font-medium leading-tight text-ink">That didn't go to plan.</h1>
        <p className="mx-auto mt-4 max-w-md text-ink-muted">An unexpected error interrupted this page. Your saved trips are safe. Try again, or head back to the start.</p>
        <div className="mt-8 flex justify-center gap-3"><Button onClick={reset}>Try again</Button><ButtonLink href="/" variant="secondary">Home</ButtonLink></div>
      </div>
    </div>
  );
}
