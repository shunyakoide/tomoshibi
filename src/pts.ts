/**
 * The rules a design's control points obey, and every edit of them as a plain `Design → Design`.
 * Each edit keeps the list ascending at `T_GAP` or more, the necks at `NECK_MIN`, the mouths at
 * `OPENING_MIN`, and ignores an index the list no longer has (the list can shrink under a held ◇:
 * ⌘Z, or a second finger's 削除). `check:persist` fuzzes them against those rules.
 * At the root beside `parts.ts`: the editor, persist and the gates all read it. Pure: no React.
 */
import { bakeBezierHandles, outerR } from "./geometry.ts";
import { LIMITS, T_GAP, NECK_MIN, OPENING_MIN, spacedOK } from "./config.ts";
import { clamp } from "./util.ts";
import type { Design, Pt } from "./types.ts";

/** The neck floor as a fraction of this body's height: `NECK_MIN` is a length, `t` is not. */
const neckT = (height: number) => NECK_MIN / height;

/**
 * How far a point may travel in `t` without passing a neighbour, which keeps `pts` ascending —
 * `fukuroTangents` is promised a sorted list. The outermost points set the neck height, so they
 * reach as far as the neck floor lets them.
 */
export function tBounds(pts: Pt[], i: number, height: number): [number, number] {
  return [
    i > 0 ? pts[i - 1].t + T_GAP : neckT(height),
    i < pts.length - 1 ? pts[i + 1].t - T_GAP : 1 - neckT(height),
  ];
}

/**
 * The neck floor applied to a whole list: the ends pushed out to `NECK_MIN` and every interior point
 * they would otherwise pass carried along at `T_GAP`, so the list `tBounds` guards stays as spaced
 * as it guards it. This is what a height change and a picked preset go through — the ◇ cannot be
 * dragged under the floor, but the floor moves when the height does. Returns `pts` itself when
 * nothing moved, so an untouched design keeps its identity (and `bodyMinR` its memo). The two
 * pushes cannot meet: at LIMITS' 60mm floor they leave 0.5 between them, and eight points at
 * `T_GAP` span 0.28.
 */
export function neckFloor(pts: Pt[], height: number): Pt[] {
  const m = neckT(height), n = pts.length;
  let out = pts;
  const set = (i: number, t: number) => { if (out === pts) out = pts.map((q) => ({ ...q })); out[i].t = t; };
  for (let i = 0; i < n; i++) { const lo = m + i * T_GAP; if (out[i].t < lo) set(i, lo); else break; }
  for (let i = n - 1; i >= 0; i--) { const hi = 1 - m - (n - 1 - i) * T_GAP; if (out[i].t > hi) set(i, hi); else break; }
  return out;
}

/**
 * A control point's radius, inside the range the app will build — and for an END point (which IS an
 * opening) no smaller than `OPENING_MIN`, the mouth being what the rib has left to be there.
 */
export const clampR = (r: number, isEnd = false) => clamp(isEnd ? OPENING_MIN : LIMITS.r[0], LIMITS.r[1], r);

/** The opening floor applied to a whole list: the two ends only. Returns `pts` itself if nothing moved. */
export function openingFloor(pts: Pt[]): Pt[] {
  const n = pts.length;
  if (n === 0 || (pts[0].r >= OPENING_MIN && pts[n - 1].r >= OPENING_MIN)) return pts;
  const out = pts.map((q) => ({ ...q }));
  out[0].r = Math.max(out[0].r, OPENING_MIN);
  out[n - 1].r = Math.max(out[n - 1].r, OPENING_MIN);
  return out;
}

/**
 * BOTH silhouette floors, in the one order that composes: `neckFloor` moves `t`, `openingFloor`
 * moves `r`, so neither undoes the other. Every surface that re-legalizes a point list calls THIS —
 * the editor's height change, a picked preset, `matchPreset`'s comparison and persist — because a
 * surface that applies one and not the other makes a design the others consider illegal, and the
 * preset chip goes dark on the shape it just drew.
 */
export const silhouetteFloors = (pts: Pt[], height: number): Pt[] => openingFloor(neckFloor(pts, height));

/**
 * The point list a picked preset yields, and the HEIGHT it yields it at. Three surfaces need that one
 * answer — the pick itself (`TomoshibiStudio`), the chip's lit state (`matchPreset`) and the chip's
 * own drawing (`presetMini`) — and each of them used to work it out again, or forget to. The drawing
 * forgot the floors: it built its miniature from `pr.pts` raw, so `たまご` advertised a ⌀38 mouth and
 * `平丸` a ⌀46 while picking either gave ⌀52 (`OPENING_MIN`). A chip whose picture is not the shape
 * it hands you is worse than no picture.
 *
 * **The height is part of the answer**, not the caller's business: a preset whose identity is a RATIO
 * carries its own (`Preset.height` — `平丸`), and picking it replaces the maker's. Resolved in ONE
 * place because the two surfaces disagreeing is the same class of bug one step along: with the
 * drawing on `pr.height` and the lit state on `p.height`, `平丸` stayed lit at a 60mm body while
 * drawing its 150mm silhouette.
 */
export const presetHeight = (pr: { height?: number }, height: number): number => pr.height ?? height;
export const presetPts = (pr: { pts: Pt[]; height?: number }, height: number): Pt[] =>
  silhouetteFloors(pr.pts.map((q) => ({ ...q })), presetHeight(pr, height));

// ---- Edits ------------------------------------------------------------------------------------

const isEndAt = (d: Design, i: number) => i === 0 || i === d.pts.length - 1;
const withPt = (d: Design, i: number, f: (q: Pt) => Pt): Design =>
  ({ ...d, pts: d.pts.map((q, j) => (j === i ? f({ ...q }) : { ...q })) });

/** What the point card and bar show for the selected ◇, or null when nothing (or nothing left) is selected. */
export function ptInfo(d: Design, i: number | null) {
  const pt = i != null ? d.pts[i] : undefined;
  if (!pt) return null;
  return {
    pt,
    // The first and last points ARE the opening, and the neck's radius — see "Profile model".
    isEnd: isEndAt(d, i!),
    // `outerR` needs two points to interpolate between.
    canDelete: d.pts.length > LIMITS.pts[0],
    // The height field's range in mm, so its arrows stop where the drag does.
    hRange: tBounds(d.pts, i!, d.height).map((v) => Math.round(v * d.height)) as [number, number],
  };
}

/** Move point `i` towards (`t`, `r`), stopping at its neighbours, the neck and the opening floor. */
export function movePt(d: Design, i: number, to: { t: number; r: number }): Design {
  if (!d.pts[i]) return d;
  return withPt(d, i, (q) => ({ ...q, r: clampR(to.r, isEndAt(d, i)), t: clamp(...tBounds(d.pts, i, d.height), to.t) }));
}

/** Set point `i`'s radius (clamped as `movePt` does) or its corner flag. */
export function patchPt(d: Design, i: number, fields: { r?: number; sharp?: boolean }): Design {
  if (!d.pts[i]) return d;
  return withPt(d, i, (q) => ({ ...q, ...fields, ...(fields.r != null && { r: clampR(fields.r, isEndAt(d, i)) }) }));
}

/** Set point `i`'s height position in mm, within the range `tBounds` gives it. */
export function setPtHeightMm(d: Design, i: number, mm: number): Design {
  if (!d.pts[i]) return d;
  return withPt(d, i, (q) => ({ ...q, t: clamp(...tBounds(d.pts, i, d.height), mm / d.height) }));
}

/**
 * Delete point `i`, unless the list is at its minimum. **Through the floors, because deleting an END
 * point promotes its neighbour to a mouth**, and a mouth has a floor the interior does not —
 * `OPENING_MIN` is 18mm above `LIMITS.r[0]`. Without it, a ◇ legally pinched to r8 beside the mouth
 * BECAME an r8 mouth: 2mm of board where a rib passes it instead of 20 (`ribMouthBand`), a koma
 * shrunk to ⌀16, no clamp and no alert — and then persist floored it back to 26 on the next reload.
 */
export function deletePt(d: Design, i: number): Design {
  if (!d.pts[i] || d.pts.length <= LIMITS.pts[0]) return d;
  return { ...d, pts: silhouetteFloors(d.pts.filter((_, j) => j !== i), d.height) };
}

/**
 * Insert a point at `mt` on the drawn shape (its radius read from `outerR`), between the two ends.
 * **Only where a point FITS**: `tBounds` lets two ◇ sit at exactly `T_GAP`, so a plain midpoint of a
 * tight pair lands `T_GAP/2` from both, and persist's `legalizePts` then dropped TWO points — the
 * new one and the neighbour it crowded. `spacedOK` is persist's own predicate, so an insert this
 * takes is one the file keeps.
 */
export function insertAt(d: Design, mt: number): Design {
  const n = d.pts.length;
  if (n >= LIMITS.pts[1] || !(mt > d.pts[0].t && mt < d.pts[n - 1].t)) return d;
  if (!spacedOK(d.pts.reduce((m, q) => Math.min(m, Math.abs(q.t - mt)), Infinity))) return d;
  return { ...d, pts: [...d.pts.map((q) => ({ ...q })), { t: mt, r: clampR(outerR(d, mt)) }].sort((a, b) => a.t - b.t) };
}

/**
 * Point `i`'s Bézier tangent on side `which` (`ho` towards the next point, `hi` the previous) aimed at
 * (`t`, `r`). A smooth interior point mirrors the opposite side; corner and end points are
 * independent per side.
 */
export function setHandle(d: Design, i: number, which: "ho" | "hi", at: { t: number; r: number }): Design {
  if (!d.pts[i]) return d;
  return withPt(d, i, (a) => {
    const h = { dt: at.t - a.t, dr: at.r - a.r }, m = { dt: -h.dt, dr: -h.dr };
    const mirror = !a.sharp && !isEndAt(d, i);
    return which === "ho" ? { ...a, ho: h, ...(mirror && { hi: m }) } : { ...a, hi: h, ...(mirror && { ho: m }) };
  });
}

/**
 * Bake Bézier handles from the current Hermite curve (shape-neutral), so `outerR` evaluates as Bézier
 * and the angles become editable. Once only: a design that already has handles is returned as is.
 */
export const bakeHandles = (d: Design): Design =>
  (d.pts.some((q) => q.ho || q.hi) ? d : { ...d, pts: bakeBezierHandles(d.pts) });
