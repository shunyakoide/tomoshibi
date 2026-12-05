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
import { layoutPlates, placed, BED_MARGIN, type Pt } from "../src/bed.ts";
import { printParts, ribRange, footprint } from "../src/parts.ts";
import type { Design } from "../src/types.ts";

let fail = 0;
const bad = (msg: string) => { console.log("FAIL:", msg); fail++; };
const ja = makeT("ja");

const design = (preset: string, height: number): Design => ({ ...DEFAULTS, ...PRESETS.find((x) => x.key === preset)!, height });
const fig = (p: Design, bed: number) => figures(p, { ...FRESH, bedW: bed, bedD: bed, route: "stl", t: ja });
const bedAlert = (p: Design, bed: number) =>
  buildAlerts(fig(p, bed), { isLit: false, bedRules: true, bedW: bed, bedD: bed, t: ja }).find((a) => a.key === "bed");

// The print view's plates: one group per kind of part, the two rings sharing one (`buildPrint`).
const GROUP = { rib: "rib", koma: "koma", stand: "stand", board: "board", ringBot: "ring", ringTop: "ring" } as const;
function plates(p: Design, ribs: number, bed: number) {
  const groups = new Map<string, { label: string; pts: Pt[] }[]>();
  for (const x of printParts(p, ribRange(ribs))) {
    const g = GROUP[x.key];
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
for (const [preset, h, bed] of [["barrel", 265, 256], ["barrel", 300, 220], ["barrel", 420, 350], ["egg", 300, 256], ["hiramaru", 330, 256]] as const) {
  const tag = `${preset} h${h} bed${bed}`;
  const f = fig(design(preset, h), bed);
  if (!f.ribBaseOver) { bad(`${tag}: expected the rib or the base to overflow`); continue; }
  if (f.heightLimit >= h) bad(`${tag}: the hint quotes ${f.heightLimit}mm, not below the current height`);
  const after = fig(design(preset, f.heightLimit), bed);
  if (after.ribBaseOver) bad(`${tag}: at the suggested ${f.heightLimit}mm the rib or the base still overflows`);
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

console.log(fail ? `\n${fail} FAIL` : "\n0 FAIL");
process.exit(fail ? 1 : 0);
