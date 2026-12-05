/**
 * Print-bed verification
 * The bed-overflow warning, the recommended body height and the print-plate preview all answer one
 * question — does this part fit this bed — and each case below is a design on which two of them
 * disagreed.
 *
 * Run:  npm run check:bed
 */
import { figures, buildAlerts } from "../src/studio/derived.ts";
import { FRESH } from "../src/studio/persist.ts";
import { PRESETS, DEFAULTS } from "../src/config.ts";
import { makeT } from "../src/i18n.ts";
import { fitOnBed, layoutPlates, placed, hull, BED_MARGIN, type Pt } from "../src/bed.ts";
import { printParts, ribRange, footprint, PLATE_GROUP } from "../src/parts.ts";
import { ribOutline2D } from "../src/geometry.ts";
import { KITS } from "../src/studio/kit.ts";
import type { Design } from "../src/types.ts";

let fail = 0;
const bad = (msg: string) => { console.log("FAIL:", msg); fail++; };
const ja = makeT("ja");

// `wide` scales the silhouette's radii: at ×2 the rib, not the base, is what limits the height.
const design = (preset: string, height: number, wide = 1): Design => {
  const pr = PRESETS.find((x) => x.key === preset)!;
  return { ...DEFAULTS, ...pr, height, pts: pr.pts.map((q) => ({ ...q, r: q.r * wide })) };
};
const fig = (p: Design, bed: number) => figures(p, { ...FRESH, bedW: bed, bedD: bed, route: "stl", t: ja });
const bedAlert = (p: Design, bed: number) =>
  buildAlerts(fig(p, bed), { isLit: false, bedRules: true, bedW: bed, bedD: bed, t: ja }).find((a) => a.key === "bed");

// The print view's plates, grouped as `buildPrint` groups them.
function plates(p: Design, ribs: number, bed: number) {
  const groups = new Map<string, { label: string; pts: Pt[] }[]>();
  for (const x of printParts(p, ribRange(ribs))) {
    const g = PLATE_GROUP[x.key];
    groups.set(g, [...(groups.get(g) ?? []), { label: x.label, pts: footprint(x.geo) }]);
  }
  const parts = [...groups.values()];
  const { placements } = layoutPlates(parts.map((g) => g.map((x) => x.pts)), bed, bed);
  return parts.flatMap((g, i) => g.map((x, j) => ({ ...x, ...placements[i][j], at: placed(x.pts, placements[i][j]) })));
}
const inside = (pts: Pt[], bed: number, m: number) => pts.every(([x, y]) => x >= m - 1e-6 && y >= m - 1e-6 && x <= bed - m + 1e-6 && y <= bed - m + 1e-6);

// ---- 1. Following the height hint clears the warning ----
// The limit is the tallest body at which the rib and the base both fit, so at that height neither
// may be reported; the hint used to round the base's length and quote the current height back.
for (const [preset, h, bed, wide] of [["barrel", 265, 256, 1], ["barrel", 300, 220, 1], ["barrel", 420, 350, 1], ["egg", 300, 256, 1], ["hiramaru", 330, 256, 1], ["barrel", 300, 256, 2], ["hiramaru", 300, 256, 2]] as const) {
  const tag = `${preset}${wide > 1 ? ` ×${wide}` : ""} h${h} bed${bed}`;
  const f = fig(design(preset, h, wide), bed);
  if (!f.ribBaseOver) { bad(`${tag}: expected the rib or the base to overflow`); continue; }
  if (f.heightLimit >= h) bad(`${tag}: the hint quotes ${f.heightLimit}mm, not below the current height`);
  const after = fig(design(preset, f.heightLimit, wide), bed);
  if (after.ribBaseOver) bad(`${tag}: at the suggested ${f.heightLimit}mm the rib or the base still overflows`);
  // …and it is the tallest such height, not merely a safe one.
  if (!fig(design(preset, f.heightLimit + 1, wide), bed).ribBaseOver) bad(`${tag}: ${f.heightLimit + 1}mm fits too, so ${f.heightLimit}mm is not the limit`);
}

// ---- 2. A part height does not shorten is named in the hint ----
// On a 110mm bed the post and the rings overflow at any height: the hint may not read as if a lower
// body cleared the warning.
{
  const a = bedAlert(design("egg", 150), 110);
  if (!a?.hint) bad("egg h150 bed110: expected a height hint");
  else if (!a.hint.includes("高さでは直りません")) bad(`egg h150 bed110: hint does not say which parts height cannot fix: ${a.hint}`);
}

// ---- 3. A part the fit test passes lies on its plate in the preview ----
// The preview kept 2mm off the bed edge and the test kept none, so a part within 4mm of the bed's
// width was "fitting" and drawn hanging 0.4–2mm off the plate.
for (const [preset, h, bed] of [["egg", 217, 256], ["egg", 218, 256], ["egg", 157, 180], ["hiramaru", 400, 420]] as const)
  for (const x of plates(design(preset, h), 1, bed))
    if (x.fits && !inside(x.at, bed, BED_MARGIN)) bad(`${preset} h${h} bed${bed}: ${x.label} fits the bed but is drawn off it`);

// ---- 4. A bowed rib is judged by its outline, not its bounding box ----
// Tilted 45° the rib fits well past the height its bounding box allows, and the preview draws it
// fitting, so neither the warning nor the height hint may hold it to the box.
for (const [preset, h] of [["egg", 270], ["egg", 285], ["barrel", 300], ["hiramaru", 300]] as const) {
  const f = fig(design(preset, h), 256);
  if (!f.ribFits) bad(`${preset} h${h} bed256: the rib is reported over the bed, though it fits tilted`);
}
// The height limit reads the rib's 2D outline, the warning its solid: the two must be one shape.
for (const preset of ["egg", "barrel", "hiramaru"]) {
  const p = design(preset, 270);
  const ext = (pts: Pt[]) => [0, 1].map((i) => Math.max(...pts.map((q) => q[i])) - Math.min(...pts.map((q) => q[i])));
  const [a, b] = [ext(hull(ribOutline2D(p))), ext(footprint(printParts(p, [0])[0].geo))];
  if (Math.abs(a[0] - b[0]) > 0.01 || Math.abs(a[1] - b[1]) > 0.01) bad(`${preset}: rib outline ${a} and solid ${b} differ`);
}

// ---- 5. The preview marks exactly the parts the warning names ----
// A part that fits nowhere is drawn in the warn colour, square or diagonal — not at a near-miss 1°
// or 89° that reads as a slip.
for (const [preset, h, bed] of [["barrel", 300, 256], ["egg", 150, 100], ["egg", 400, 256], ["egg", 200, 256]] as const) {
  const tag = `${preset} h${h} bed${bed}`;
  const over = new Set(fig(design(preset, h), bed).overParts.map((x) => x.split(" ")[0]));
  const shown = new Set(plates(design(preset, h), 1, bed).filter((x) => !x.fits).map((x) => x.label));
  if ([...over].sort().join() !== [...shown].sort().join()) bad(`${tag}: warning names ${[...over]}, preview marks ${[...shown]}`);
  for (const x of plates(design(preset, h), 1, bed))
    if (!x.fits && x.angle % 45 !== 0) bad(`${tag}: ${x.label} does not fit and lies at ${x.angle}°`);
}

// ---- 6. A part that fits no bed does not push the others off theirs ----
// The rings share one group; sized by the bigger (which fits nowhere), its cells were wider than
// the bed and the smaller ring, which fits, was drawn off the plate.
for (const [preset, h, bed] of [["egg", 150, 100], ["egg", 150, 110], ["barrel", 300, 256]] as const) {
  const tag = `${preset} h${h} bed${bed}`;
  const all = plates(design(preset, h), 2, bed);
  for (const x of all) {
    if (x.fits && !inside(x.at, bed, BED_MARGIN)) bad(`${tag}: ${x.label} fits the bed but is drawn off it`);
    if (!x.fits && all.filter((y) => y.plate === x.plate).length > 1) bad(`${tag}: ${x.label} does not fit but shares plate ${x.plate}`);
  }
}

// ---- 7. Every rib STL fits the bed the preview fits one rib on ----
// Several ribs used to share one file, side by side: eight on a 256mm bed made one 841mm object
// while the preview spread them over four plates.
{
  const s = { ...FRESH, p: design("egg", 217) };
  const files = KITS.stl.files(s, 8, ja);
  const ribs = Object.keys(files).filter((f) => f.includes("_rib"));
  if (ribs.length !== 8) bad(`8 ribs: ${ribs.length} rib files (${ribs.join(", ")})`);
  for (const name of ribs) {
    // Binary STL: an 80-byte header, a count, then 50 bytes a triangle, its three corners at +12.
    const v = new DataView(files[name].buffer, files[name].byteOffset);
    const pts: Pt[] = [];
    for (let i = 0, n = v.getUint32(80, true); i < n; i++)
      for (let c = 0; c < 3; c++) { const o = 84 + i * 50 + 12 + c * 12; pts.push([v.getFloat32(o, true), v.getFloat32(o + 4, true)]); }
    if (!fitOnBed(hull(pts), 256, 256).fits) bad(`8 ribs: ${name} does not fit a 256mm bed`);
  }
}

console.log(fail ? `\n${fail} FAIL` : "\n0 FAIL");
process.exit(fail ? 1 : 0);
