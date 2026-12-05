// One module serves every caller that asks whether a part fits the bed — the overflow warning, the
// recommended maximum body height, the print-plate preview — so they can never disagree. Pure: no
// three.js, no DOM.

/** A point in a part's own bed plane (mm). A part's footprint is a list of them. */
export type Pt = [number, number];

/** Convex hull (Andrew's monotone chain), counter-clockwise. A part turns on the bed as its hull does. */
export function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (q: Pt[]) => {
    const out: Pt[] = [];
    for (const x of q) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], x) <= 0) out.pop();
      out.push(x);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

// Kept clear at each bed edge, by the fit test and the preview alike: a printer rarely prints right
// up to the edge, and a preview that pads the edge while the test does not shows a "fitting" part
// hanging off it.
export const BED_MARGIN = 2;

// The footprint turned by `deg` (counter-clockwise, as three.js `rotateZ`) and its bounding box.
function turned(pts: Pt[], deg: number) {
  const th = (deg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    const u = x * c - y * s, v = x * s + y * c;
    x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
  }
  return { x0, y0, w: x1 - x0, d: y1 - y0 };
}

/**
 * A footprint on a W×D bed → { fits, angle } (angle in degrees, in the bed plane, as `rotateZ`).
 * Policy: axis-aligned whenever it fits that way, the long side along the bed's long side; tilting
 * only when the part would overrun the bed edge. A needed tilt sweeps the half turn for the
 * best-fitting angle — ≈45° on a square bed, steeper or shallower on a rectangular one. A part that
 * fits at no angle lies at 0°, 45°, 90° or 135°.
 */
export function fitOnBed(pts: Pt[], W: number, D: number): { fits: boolean; angle: number } {
  const w = W - 2 * BED_MARGIN, d = D - 2 * BED_MARGIN;
  const ratio = (deg: number) => { const b = turned(pts, deg); return Math.max(b.w / w, b.d / d); };
  const ok = (r: number) => r <= 1.0001;
  const flat = turned(pts, 0);
  const pref = (flat.w >= flat.d) === (w >= d) ? 0 : 90;
  for (const deg of [pref, 90 - pref]) if (ok(ratio(deg))) return { fits: true, angle: deg };
  let best = Infinity, angle = 0;
  for (let deg = 1; deg < 180; deg++) {
    const r = ratio(deg);
    if (r < best) { best = r; angle = deg; }
  }
  if (ok(best)) return { fits: true, angle };
  // Fits at no angle: lie square or diagonal, whichever overhangs least. The best near-miss is an
  // arbitrary 1° or 89°, which reads as a mistake rather than as "too big".
  angle = [0, 45, 90, 135].reduce((a, b) => (ratio(b) < ratio(a) ? b : a));
  return { fits: false, angle };
}

/** Where a part goes: turn it by `angle`, then move it by (dx, dy) onto plate `plate`, whose bed is [0,W]×[0,D]. */
export type Placement = { plate: number; angle: number; fits: boolean; dx: number; dy: number };

const GAP = 8;   // spacing between parts on a print plate (mm)

/**
 * Lay groups of parts onto plates: each group in equal cells sized by its largest part, centred on
 * the bed, spilling onto further plates when full; a new group starts a new plate. A part that fits
 * no bed gets a plate of its own, centred, so the cells are sized by the parts that do fit and
 * those stay on their plate. Returns one placement per part, in the order given, and the number of
 * plates.
 */
export function layoutPlates(groups: Pt[][][], W: number, D: number): { placements: Placement[][]; plates: number } {
  let plates = 0;
  const placements = groups.map((items) => {
    const parts = items.map((pts) => {
      const { fits, angle } = fitOnBed(pts, W, D);
      return { fits, angle, ...turned(pts, angle) };
    });
    const out: Placement[] = [];
    const fit = parts.map((x, i) => ({ ...x, i })).filter((x) => x.fits);
    if (fit.length) {
      const mW = Math.max(...fit.map((x) => x.w)), mD = Math.max(...fit.map((x) => x.d));
      const cW = mW + GAP, cD = mD + GAP;
      const cols = Math.max(1, Math.floor((W - GAP) / cW));
      const rows = Math.max(1, Math.floor((D - GAP) / cD));
      const per = cols * rows;
      fit.forEach((pt, i) => {
        const onPlate = Math.min(per, fit.length - Math.floor(i / per) * per);   // parts on this plate
        const uc = Math.min(cols, onPlate), ur = Math.ceil(onPlate / cols);      // columns/rows actually used
        const gridW = uc * cW - GAP, gridD = ur * cD - GAP;
        const ox = Math.max(BED_MARGIN, (W - gridW) / 2), oy = Math.max(BED_MARGIN, (D - gridD) / 2);   // centre on the bed
        out[pt.i] = {
          plate: plates + Math.floor(i / per), angle: pt.angle, fits: true,
          dx: ox + ((i % per) % cols) * cW + (mW - pt.w) / 2 - pt.x0,
          dy: oy + Math.floor((i % per) / cols) * cD + (mD - pt.d) / 2 - pt.y0,
        };
      });
      plates += Math.ceil(fit.length / per);
    }
    parts.forEach((pt, i) => {
      if (!pt.fits) out[i] = { plate: plates++, angle: pt.angle, fits: false, dx: (W - pt.w) / 2 - pt.x0, dy: (D - pt.d) / 2 - pt.y0 };
    });
    return out;
  });
  return { placements, plates };
}

/** The footprint as placed: turned and moved, in its plate's bed coordinates. */
export function placed(pts: Pt[], pl: Placement): Pt[] {
  const th = (pl.angle * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  return pts.map(([x, y]) => [x * c - y * s + pl.dx, x * s + y * c + pl.dy]);
}
