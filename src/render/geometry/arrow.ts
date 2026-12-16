/**
 * Géométrie des flèches d'attaque (style des miniatures, demande du 2026-12-16) : corps courbe et lisse (spline de
 * Catmull-Rom centripète) qui part de l'unité et suit l'axe tracé, largeur légèrement décroissante, pointe alignée sur la
 * tangente finale. Contour = décalage de la courbe de part et d'autre (offset), demi-largeur bornée par le rayon de
 * courbure local : le polygone ne se croise jamais (vérifié par test). Unités : celles des points donnés.
 */
export interface P { x: number; y: number }

const sub = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
const len = (a: P): number => Math.hypot(a.x, a.y);

/** Spline de Catmull-Rom centripète passant par les points, échantillonnée. */
export function catmullRom(pts: readonly P[], perSeg = 16): P[] {
  if (pts.length < 2) return [...pts];
  const ext = [
    { x: 2 * pts[0]!.x - pts[1]!.x, y: 2 * pts[0]!.y - pts[1]!.y }, ...pts,
    { x: 2 * pts[pts.length - 1]!.x - pts[pts.length - 2]!.x, y: 2 * pts[pts.length - 1]!.y - pts[pts.length - 2]!.y },
  ];
  const out: P[] = [];
  for (let i = 1; i < ext.length - 2; i++) {
    const p0 = ext[i - 1]!, p1 = ext[i]!, p2 = ext[i + 1]!, p3 = ext[i + 2]!;
    const t01 = Math.sqrt(Math.max(1e-9, len(sub(p1, p0))));
    const t12 = Math.sqrt(Math.max(1e-9, len(sub(p2, p1))));
    const t23 = Math.sqrt(Math.max(1e-9, len(sub(p3, p2))));
    const m1 = {
      x: (p2.x - p1.x + t12 * ((p1.x - p0.x) / t01 - (p2.x - p0.x) / (t01 + t12))),
      y: (p2.y - p1.y + t12 * ((p1.y - p0.y) / t01 - (p2.y - p0.y) / (t01 + t12))),
    };
    const m2 = {
      x: (p2.x - p1.x + t12 * ((p3.x - p2.x) / t23 - (p3.x - p1.x) / (t12 + t23))),
      y: (p2.y - p1.y + t12 * ((p3.y - p2.y) / t23 - (p3.y - p1.y) / (t12 + t23))),
    };
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg, t2 = t * t, t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      out.push({ x: h00 * p1.x + h10 * m1.x + h01 * p2.x + h11 * m2.x, y: h00 * p1.y + h10 * m1.y + h01 * p2.y + h11 * m2.y });
    }
  }
  out.push({ ...pts[pts.length - 1]! });
  return out;
}

/** Rééchantillonne une polyligne à pas constant (au moins 2 points). */
export function resampleBy(pts: readonly P[], step: number): P[] {
  const out: P[] = [{ ...pts[0]! }];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!;
    const l = len(sub(b, a));
    let d = step - acc;
    while (d <= l) { out.push({ x: a.x + ((b.x - a.x) * d) / l, y: a.y + ((b.y - a.y) * d) / l }); d += step; }
    acc = l - (d - step);
  }
  const last = pts[pts.length - 1]!;
  if (len(sub(out[out.length - 1]!, last)) > step * 0.25) out.push({ ...last }); else out[out.length - 1] = { ...last };
  return out;
}

export interface ArrowOptions {
  /** Largeur du corps au départ et à la base de la pointe. */
  width0: number;
  width1: number;
  /** Pointe : longueur et largeur (en multiples de width1). */
  headLength: number;
  headWidth: number;
}

/**
 * Contour d'une flèche le long de l'axe `axis` (au moins 2 points). Renvoie le polygone (sens trigonométrique ou non),
 * sans auto-intersection, ou [] si l'axe est trop court.
 */
export function arrowOutline(axis: readonly P[], o: ArrowOptions): P[] {
  if (axis.length < 2) return [];
  const raw = catmullRom(axis);
  const total = raw.reduce((s, p, i) => (i ? s + len(sub(p, raw[i - 1]!)) : 0), 0);
  const headLen = Math.min(o.headLength * o.width1, total * 0.45);
  if (total < headLen * 1.2 || total <= 0) return [];
  const step = Math.max(o.width1 * 0.35, total / 200);
  const c = resampleBy(raw, step);
  // Base de la pointe : à headLen de la fin, le long de la courbe.
  let acc = 0;
  let baseIdx = c.length - 1;
  for (let i = c.length - 1; i > 0; i--) { acc += len(sub(c[i]!, c[i - 1]!)); if (acc >= headLen) { baseIdx = i - 1; break; } }
  const body = c.slice(0, baseIdx + 1);
  const tip = c[c.length - 1]!;
  if (body.length < 2) return [];
  // Tangentes et normales lissées.
  const tan = body.map((_, i) => {
    const a = body[Math.max(0, i - 1)]!, b = body[Math.min(body.length - 1, i + 1)]!;
    const d = sub(b, a); const l = len(d) || 1;
    return { x: d.x / l, y: d.y / l };
  });
  // Rayon de courbure local (3 points) : la demi-largeur ne doit pas le dépasser (sinon le décalage se croise).
  const radius = body.map((p, i) => {
    if (i === 0 || i === body.length - 1) return Infinity;
    const a = body[i - 1]!, b = body[i + 1]!;
    const ab = len(sub(b, a)), ap = len(sub(p, a)), pb = len(sub(b, p));
    const cross = Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x));
    return cross < 1e-12 ? Infinity : (ab * ap * pb) / (2 * cross);
  });
  const n = body.length;
  const half = body.map((_, i) => {
    const w = (o.width0 + (o.width1 - o.width0) * (i / (n - 1))) / 2;
    let r = Infinity;
    for (let k = Math.max(0, i - 3); k <= Math.min(n - 1, i + 3); k++) r = Math.min(r, radius[k]!);
    return Math.min(w, r * 0.85);
  });
  const left = body.map((p, i) => ({ x: p.x - tan[i]!.y * half[i]!, y: p.y + tan[i]!.x * half[i]! }));
  const right = body.map((p, i) => ({ x: p.x + tan[i]!.y * half[i]!, y: p.y - tan[i]!.x * half[i]! }));
  const base = body[n - 1]!;
  // Pointe alignée sur la direction base → extrémité (corps et pointe partagent la même normale à la base).
  const dir = sub(tip, base); const dl = len(dir) || 1;
  const u = { x: dir.x / dl, y: dir.y / dl };
  const hw = (o.headWidth * o.width1) / 2;
  const headL = { x: base.x - u.y * hw, y: base.y + u.x * hw };
  const headR = { x: base.x + u.y * hw, y: base.y - u.x * hw };
  // Raccord : les derniers points du corps suivent la normale de la pointe.
  left[n - 1] = { x: base.x - u.y * half[n - 1]!, y: base.y + u.x * half[n - 1]! };
  right[n - 1] = { x: base.x + u.y * half[n - 1]!, y: base.y - u.x * half[n - 1]! };
  return [...left, headL, tip, headR, ...right.reverse()];
}

/** Vrai si deux arêtes non adjacentes du polygone se coupent. */
export function selfIntersects(poly: readonly P[]): boolean {
  const n = poly.length;
  const inter = (a: P, b: P, c: P, d: P): boolean => {
    const o = (p: P, q: P, r: P): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  };
  for (let i = 0; i < n; i++) {
    const a = poly[i]!, b = poly[(i + 1) % n]!;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (inter(a, b, poly[j]!, poly[(j + 1) % n]!)) return true;
    }
  }
  return false;
}

/** Points d'un polygone tracé en tirets (pour le contour du second échelon). */
export function dashSegments(ring: readonly P[], dash: number, gap: number, closed = true): [P, P][] {
  const pts = closed ? [...ring, ring[0]!] : [...ring];
  const out: [P, P][] = [];
  let on = true;
  let left = dash;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1]!;
    const b = pts[i]!;
    let l = len(sub(b, a));
    while (l > 1e-9) {
      const s = Math.min(left, l);
      const m = { x: a.x + ((b.x - a.x) * s) / l, y: a.y + ((b.y - a.y) * s) / l };
      if (on) out.push([a, m]);
      a = m; l -= s; left -= s;
      if (left <= 1e-9) { on = !on; left = on ? dash : gap; }
    }
  }
  return out;
}
