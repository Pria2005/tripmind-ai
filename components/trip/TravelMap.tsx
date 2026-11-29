"use client";

import "leaflet/dist/leaflet.css";
import type { Map as LMap, LayerGroup } from "leaflet";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/client/auth";
import { DAY_COLORS } from "@/lib/constants";
import { formatClock } from "@/lib/format";
import type { Trip } from "@/types/trip";

interface Props {
  trip: Trip;
  /** 0 = all days */
  activeDay: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  className?: string;
}

interface Pin {
  id: string;
  name: string;
  lat: number;
  lng: number;
  day: number;
  n: number;
  time: string;
}

function pinsFor(trip: Trip): Pin[] {
  const out: Pin[] = [];
  for (const d of trip.days) {
    let n = 0;
    for (const a of d.activities) {
      n++;
      if (a.latitude == null || a.longitude == null) continue;
      out.push({ id: a.id, name: a.name, lat: a.latitude, lng: a.longitude, day: d.dayNumber, n, time: a.startTime });
    }
  }
  return out;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const colorOf = (day: number) => DAY_COLORS[(day - 1) % DAY_COLORS.length];

function pinHtml(color: string, n: number) {
  return `<svg width="30" height="38" viewBox="0 0 30 38"><path d="M15 1C7.8 1 2 6.7 2 13.8 2 23 15 37 15 37s13-14 13-23.2C28 6.7 22.2 1 15 1z" fill="${color}" stroke="#FBF8F2" stroke-width="2"/></svg><span>${n}</span>`;
}

/* ───────────────────────── Leaflet implementation ───────────────────────── */
function LeafletMap({ trip, activeDay, selectedId, onSelect, className }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const markers = useRef<Map<string, import("leaflet").Marker>>(new Map());
  const [ready, setReady] = useState(false);
  const leaflet = useRef<typeof import("leaflet") | null>(null);

  useEffect(() => {
    let dead = false;
    (async () => {
      const L = await import("leaflet");
      if (dead || !el.current || map.current) return;
      leaflet.current = L;
      const m = L.map(el.current, { zoomControl: true, scrollWheelZoom: false, attributionControl: true }).setView([trip.destination.latitude, trip.destination.longitude], 11);
      L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: "abcd",
        maxZoom: 19,
      }).addTo(m);
      layer.current = L.layerGroup().addTo(m);
      map.current = m;
      // enable wheel zoom only after the user focuses the map, so the page scrolls normally
      m.on("focus", () => m.scrollWheelZoom.enable());
      m.on("blur", () => m.scrollWheelZoom.disable());
      setReady(true);
    })();
    const markerMap = markers.current;
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
      layer.current = null;
      markerMap.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // draw markers and routes
  useEffect(() => {
    const L = leaflet.current;
    const m = map.current;
    const g = layer.current;
    if (!ready || !L || !m || !g) return;
    g.clearLayers();
    markers.current.clear();

    const pins = pinsFor(trip);
    const visibleDays = activeDay === 0 ? trip.days.map((d) => d.dayNumber) : [activeDay];
    const bounds: [number, number][] = [];

    for (const dn of visibleDays) {
      const day = trip.days.find((d) => d.dayNumber === dn);
      if (!day) continue;
      const dp = pins.filter((p) => p.day === dn);
      if (dp.length > 1) {
        L.polyline(
          dp.map((p) => [p.lat, p.lng] as [number, number]),
          { color: colorOf(dn), weight: 3, opacity: 0.85, dashArray: "2 8", lineCap: "round" }
        ).addTo(g);
      }
      for (const p of dp) {
        const icon = L.divIcon({ className: "", html: `<div class="tm-pin" data-id="${esc(p.id)}">${pinHtml(colorOf(p.day), p.n)}</div>`, iconSize: [30, 38], iconAnchor: [15, 37], popupAnchor: [0, -34] });
        const mk = L.marker([p.lat, p.lng], { icon, keyboard: true, title: p.name })
          .bindPopup(`<strong>${esc(p.name)}</strong><br/><span style="color:#6b766e">Day ${p.day} · ${esc(formatClock(p.time))}</span>`)
          .on("click", () => onSelect(p.id))
          .addTo(g);
        markers.current.set(p.id, mk);
        bounds.push([p.lat, p.lng]);
      }
    }
    if (bounds.length > 1) m.fitBounds(bounds, { padding: [44, 44], maxZoom: 14, animate: true });
    else if (bounds.length === 1) m.setView(bounds[0], 13);
    else m.setView([trip.destination.latitude, trip.destination.longitude], 11);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, trip.days, activeDay]);

  // highlight the selected item
  useEffect(() => {
    if (!ready) return;
    markers.current.forEach((mk, id) => {
      const node = mk.getElement()?.querySelector(".tm-pin");
      node?.classList.toggle("is-active", id === selectedId);
      node?.classList.toggle("is-dim", !!selectedId && id !== selectedId);
    });
    if (selectedId) {
      const mk = markers.current.get(selectedId);
      if (mk && map.current) {
        map.current.panTo(mk.getLatLng(), { animate: true });
        mk.openPopup();
      }
    }
  }, [selectedId, ready, trip.days, activeDay]);

  return <div ref={el} tabIndex={0} className={className} role="application" aria-label="Trip map" />;
}

/* ───────────────────────── Google Maps implementation ───────────────────────── */
let googleLoader: Promise<void> | null = null;
function loadGoogle(key: string): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  const w = window as unknown as { google?: { maps?: unknown } };
  if (w.google?.maps) return Promise.resolve();
  if (googleLoader) return googleLoader;
  googleLoader = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async`;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      googleLoader = null;
      reject(new Error("Google Maps failed to load"));
    };
    document.head.appendChild(s);
  });
  return googleLoader;
}

function GoogleMapView({ trip, activeDay, selectedId, onSelect, className, apiKey, onFail }: Props & { apiKey: string; onFail: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const overlays = useRef<any[]>([]);
  const markerById = useRef<Map<string, any>>(new Map());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let dead = false;
    loadGoogle(apiKey)
      .then(async () => {
        const g = (window as any).google;
        await g.maps.importLibrary("maps");
        await g.maps.importLibrary("marker");
        if (dead || !el.current) return;
        mapRef.current = new g.maps.Map(el.current, {
          center: { lat: trip.destination.latitude, lng: trip.destination.longitude },
          zoom: 11,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          gestureHandling: "cooperative",
        });
        setReady(true);
      })
      .catch(() => !dead && onFail());
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const g = (window as any).google;
    overlays.current.forEach((o) => o.setMap?.(null));
    overlays.current = [];
    markerById.current.clear();
    const bounds = new g.maps.LatLngBounds();
    const visible = activeDay === 0 ? trip.days.map((d) => d.dayNumber) : [activeDay];
    const pins = pinsFor(trip);
    for (const dn of visible) {
      const dp = pins.filter((p) => p.day === dn);
      if (dp.length > 1) {
        overlays.current.push(
          new g.maps.Polyline({ map: mapRef.current, path: dp.map((p) => ({ lat: p.lat, lng: p.lng })), strokeColor: colorOf(dn), strokeOpacity: 0, icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 0.9, scale: 3 }, offset: "0", repeat: "12px" }] })
        );
      }
      for (const p of dp) {
        const mk = new g.maps.Marker({
          map: mapRef.current,
          position: { lat: p.lat, lng: p.lng },
          title: p.name,
          label: { text: String(p.n), color: "#fff", fontWeight: "700", fontSize: "12px" },
          icon: { path: g.maps.SymbolPath.CIRCLE, scale: 13, fillColor: colorOf(p.day), fillOpacity: 1, strokeColor: "#FBF8F2", strokeWeight: 2 },
        });
        mk.addListener("click", () => onSelect(p.id));
        overlays.current.push(mk);
        markerById.current.set(p.id, mk);
        bounds.extend({ lat: p.lat, lng: p.lng });
      }
    }
    if (!bounds.isEmpty()) mapRef.current.fitBounds(bounds, 56);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, trip.days, activeDay]);

  useEffect(() => {
    if (!ready) return;
    markerById.current.forEach((mk, id) => mk.setZIndex(id === selectedId ? 999 : 1));
    const mk = selectedId ? markerById.current.get(selectedId) : null;
    if (mk) mapRef.current?.panTo(mk.getPosition());
  }, [selectedId, ready]);

  return <div ref={el} className={className} role="application" aria-label="Trip map" />;
}

export function TravelMap(props: Props) {
  const { status } = useAuth();
  const key = status?.features.googleBrowserMap ? status.googleMapsBrowserKey : null;
  const [googleFailed, setGoogleFailed] = useState(false);
  if (key && !googleFailed) return <GoogleMapView {...props} apiKey={key} onFail={() => setGoogleFailed(true)} />;
  return <LeafletMap {...props} />;
}
