import { ButtonLink } from "@/components/ui/Button";
import { Topo } from "@/components/Topo";

export default function NotFound() {
  return (
    <div className="relative overflow-hidden">
      <Topo seed={13} rings={14} size={900} className="pointer-events-none absolute inset-0 h-full w-full text-moss-700/10" />
      <div className="container-page relative grid min-h-[65vh] place-items-center py-24 text-center">
        <div>
          <p className="eyebrow">Off the map</p>
          <h1 className="mt-3 font-display text-[64px] font-medium leading-none text-ink sm:text-[96px]">404</h1>
          <p className="mx-auto mt-5 max-w-md text-ink-muted">That page doesn't exist — which, to be fair, is the best way to get lost on purpose.</p>
          <div className="mt-8 flex justify-center gap-3"><ButtonLink href="/">Back home</ButtonLink><ButtonLink href="/planner" variant="secondary">Plan a trip</ButtonLink></div>
        </div>
      </div>
    </div>
  );
}
