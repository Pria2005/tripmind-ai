import Link from "next/link";
import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="no-print mt-24 border-t border-ink/10">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-[14px] leading-relaxed text-ink-muted">
            An AI travel planner that reads local guides, checks real places and routes, and tells you honestly when a plan doesn't add up.
          </p>
        </div>
        <div>
          <p className="eyebrow">Explore</p>
          <ul className="mt-4 space-y-2.5 text-[14px]">
            <li><Link className="text-ink-soft hover:text-clay-600" href="/planner">Plan a trip</Link></li>
            <li><Link className="text-ink-soft hover:text-clay-600" href="/dashboard">Saved trips</Link></li>
            <li><Link className="text-ink-soft hover:text-clay-600" href="/#destinations">Destinations</Link></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow">Good to know</p>
          <p className="mt-4 text-[13px] leading-relaxed text-ink-muted">
            Prices, opening hours and availability are estimates, not verified data. Confirm details with providers before you travel. TripMind doesn't book flights, hotels or activities.
          </p>
        </div>
      </div>
      <div className="border-t border-ink/10 py-5 text-center text-[12px] text-ink-faint">© {new Date().getFullYear()} TripMind AI · Built with Next.js, RAG and Google Maps Platform</div>
    </footer>
  );
}
