import { ArrowRight, BookOpenCheck, MapPinned, MessageSquareQuote, ReceiptText, ScanSearch, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Hero } from "@/components/landing/Hero";
import { Topo } from "@/components/Topo";
import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { DESTINATIONS } from "@/lib/data/destinations";

const STEPS = [
  { n: "01", title: "Tell us the shape of the trip", body: "Dates, budget, who's coming and what you love. No forms with forty fields — just the things that change the plan." },
  { n: "02", title: "We research like a local would", body: "TripMind retrieves passages from regional guides, finds real places and checks how long it actually takes to get between them." },
  { n: "03", title: "Then we try to break the plan", body: "A validator hunts for overloaded days, duplicate stops, silly drives and busted budgets — and fixes what it can before you ever see it." },
  { n: "04", title: "You edit by talking", body: "“Make day 2 calmer.” “Add a sunset spot.” “Cheaper dinners.” The assistant changes the plan and shows exactly what moved." },
];

const FEATURES = [
  { icon: BookOpenCheck, title: "Grounded in local guides", body: "Recommendations come with the guide passage they were drawn from, so you can see why a place made the cut." },
  { icon: ShieldCheck, title: "Real places, never invented", body: "Stops are matched to verified listings. If something can't be matched, it's flagged — not quietly made up." },
  { icon: ReceiptText, title: "Honest budgets", body: "Stay, food, transport and activities are itemised as estimates. When a plan is over budget, it says so and tells you why." },
  { icon: MapPinned, title: "Routes you can believe", body: "Drive times between every stop, a colour per day on the map, and a warning when a day is mostly spent in a car." },
  { icon: ScanSearch, title: "A plan that checks itself", body: "Schedule conflicts, late finishes and excessive travel are caught and corrected automatically, and logged for you." },
  { icon: MessageSquareQuote, title: "Conversational edits", body: "Ask in plain language. Changes are applied by code, validated again, and can be undone in one tap." },
];

export default function Home() {
  const picks = DESTINATIONS.slice(0, 4).map((d) => ({ slug: d.slug, name: d.name }));
  return (
    <>
      <Hero destinations={picks} />

      {/* quiet proof strip */}
      <section className="border-y border-ink/10 bg-paper-200/50">
        <div className="container-page grid gap-6 py-7 text-[13.5px] text-ink-soft sm:grid-cols-3">
          {["Costs and hours shown as estimates — never as verified facts", "Every place matched to a real listing or clearly flagged", "No booking, no affiliate nudges, no surprise upsells"].map((t) => (
            <p key={t} className="flex items-start gap-3"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-clay-500" />{t}</p>
          ))}
        </div>
      </section>

      {/* how it works */}
      <section id="how" className="container-page scroll-mt-24 py-24 sm:py-32">
        <Reveal><p className="eyebrow">How it works</p></Reveal>
        <Reveal delay={0.05}><h2 className="mt-4 max-w-3xl font-display text-[40px] font-medium leading-[1.04] tracking-tight text-ink sm:text-[56px]">From a vague idea to a day-by-day plan, in about a minute.</h2></Reveal>
        <ol className="mt-16 grid gap-x-12 gap-y-14 md:grid-cols-2">
          {STEPS.map((s, i) => (
            <Reveal key={s.n} as="li" delay={(i % 2) * 0.08} className="relative border-t border-ink/15 pt-6">
              <span className="font-display text-[15px] italic text-clay-500">{s.n}</span>
              <h3 className="mt-2 font-display text-[26px] font-medium leading-tight text-ink">{s.title}</h3>
              <p className="mt-3 max-w-md text-[15.5px] leading-relaxed text-ink-muted">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* features */}
      <section className="relative overflow-hidden bg-moss-800 py-24 text-paper-50 sm:py-32">
        <Topo seed={31} rings={18} size={1100} className="pointer-events-none absolute -right-60 -top-40 h-[900px] w-[900px] text-paper-50/[0.08]" />
        <div className="container-page relative">
          <Reveal><p className="eyebrow !text-moss-200">Why it feels different</p></Reveal>
          <Reveal delay={0.05}><h2 className="mt-4 max-w-3xl font-display text-[40px] font-medium leading-[1.04] tracking-tight sm:text-[56px]">Less “top 10 places”. More <em className="font-normal italic text-saffron-300">“here's why, and here's what it costs.”</em></h2></Reveal>
          <div className="mt-16 grid gap-px overflow-hidden rounded-3xl bg-paper-50/15 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 0.07} className="bg-moss-800 p-8 transition-colors hover:bg-moss-700/80">
                <f.icon size={26} strokeWidth={1.5} className="text-saffron-300" />
                <h3 className="mt-5 font-display text-[23px] font-medium leading-tight">{f.title}</h3>
                <p className="mt-3 text-[14.5px] leading-relaxed text-paper-200/90">{f.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* destinations */}
      <section id="destinations" className="container-page scroll-mt-24 py-24 sm:py-32">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <Reveal><p className="eyebrow">Start somewhere</p></Reveal>
            <Reveal delay={0.05}><h2 className="mt-4 font-display text-[40px] font-medium leading-[1.04] tracking-tight text-ink sm:text-[56px]">Start with ones we know well.</h2></Reveal>
          </div>
          <Reveal><p className="max-w-sm text-[14.5px] leading-relaxed text-ink-muted">These fifteen come with hand-written guides and curated places. Every other city and town in India works too, using real places from OpenStreetMap (or Google Places when you add a key).</p></Reveal>
        </div>
        <ul className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {DESTINATIONS.map((d, i) => (
            <Reveal as="li" key={d.slug} delay={(i % 3) * 0.07}>
              <Link href={`/planner?destination=${encodeURIComponent(d.name)}`} className="ticket ticket-notch group relative block h-full overflow-hidden p-0 transition-transform duration-300 hover:-translate-y-1" style={{ ["--notch-y" as string]: "96px" }}>
                <div className="relative h-24 overflow-hidden rounded-t-[18px] border-b border-dashed border-ink/20 bg-paper-200/60">
                  <Topo seed={d.name.length * 17 + i} rings={9} size={360} centers={2} className="absolute inset-0 h-full w-full text-moss-700/25 transition-transform duration-700 group-hover:scale-110" />
                  <p className="absolute bottom-3 left-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">{d.region}</p>
                </div>
                <div className="flex items-end justify-between gap-4 p-5 pt-4">
                  <div>
                    <h3 className="font-display text-[28px] font-medium leading-none text-ink">{d.name}</h3>
                    <p className="mt-2 text-[13.5px] italic leading-snug text-ink-muted">{d.tagline}</p>
                  </div>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-ink/15 transition-colors group-hover:border-clay-500 group-hover:bg-clay-500 group-hover:text-paper-50"><ArrowRight size={17} /></span>
                </div>
              </Link>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* closing */}
      <section className="container-page pb-8">
        <Reveal className="relative overflow-hidden rounded-[32px] bg-clay-500 px-8 py-16 text-center text-paper-50 sm:px-16 sm:py-24">
          <Topo seed={77} rings={16} size={900} className="pointer-events-none absolute inset-0 h-full w-full text-paper-50/[0.14]" />
          <div className="relative">
            <h2 className="mx-auto max-w-2xl font-display text-[38px] font-medium leading-[1.05] sm:text-[58px]">Your next trip is one honest conversation away.</h2>
            <p className="mx-auto mt-5 max-w-lg text-[16px] text-clay-50/90">No account needed to try it. Plan, tweak, and decide whether it's worth saving.</p>
            <ButtonLink href="/planner" variant="secondary" size="lg" className="mt-9 !border-transparent !bg-paper-50 !text-clay-700 hover:!bg-paper-100">Plan my trip <ArrowRight size={18} /></ButtonLink>
          </div>
        </Reveal>
      </section>
    </>
  );
}
