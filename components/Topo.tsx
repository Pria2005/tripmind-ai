/**
 * Procedural topographic contour lines — the visual motif of the product.
 * Deterministic per seed so server and client render the same SVG.
 */
function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothClosedPath(pts: [number, number][]): string {
  const n = pts.length;
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + " Z";
}

export function Topo({
  seed = 7,
  rings = 10,
  size = 600,
  className,
  strokeWidth = 1,
  centers = 1,
}: {
  seed?: number;
  rings?: number;
  size?: number;
  className?: string;
  strokeWidth?: number;
  centers?: 1 | 2;
}) {
  const rand = rng(seed);
  const paths: { d: string; o: number }[] = [];
  const c = size / 2;
  const R = size * 0.46;

  const makeCenter = (cx: number, cy: number, scale: number, phaseSeed: number) => {
    const r2 = rng(phaseSeed);
    const ph = [r2() * 6.28, r2() * 6.28, r2() * 6.28];
    const k = [2 + Math.floor(r2() * 2), 3 + Math.floor(r2() * 2), 5];
    for (let i = 1; i <= rings; i++) {
      const base = (i / rings) * R * scale;
      const amp = 0.05 + (i / rings) * 0.16;
      const pts: [number, number][] = [];
      const n = 44;
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2;
        const wob = 1 + amp * (Math.sin(k[0] * a + ph[0] + i * 0.12) * 0.55 + Math.sin(k[1] * a + ph[1] - i * 0.09) * 0.3 + Math.sin(k[2] * a + ph[2]) * 0.15);
        pts.push([cx + Math.cos(a) * base * wob, cy + Math.sin(a) * base * wob * 0.88]);
      }
      paths.push({ d: smoothClosedPath(pts), o: 0.28 + (i / rings) * 0.5 });
    }
  };

  makeCenter(c, c, 1, Math.floor(rand() * 1e6));
  if (centers === 2) makeCenter(c * 1.55, c * 0.7, 0.55, Math.floor(rand() * 1e6));

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} fill="none" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      {paths.map((p, i) => (
        <path key={i} d={p.d} stroke="currentColor" strokeWidth={strokeWidth} opacity={p.o} />
      ))}
    </svg>
  );
}
