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
import type { Design } from "../src/types.ts";

let fail = 0;
const bad = (msg: string) => { console.log("FAIL:", msg); fail++; };
const ja = makeT("ja");

const design = (preset: string, height: number): Design => ({ ...DEFAULTS, ...PRESETS.find((x) => x.key === preset)!, height });
const fig = (p: Design, bed: number) => figures(p, { ...FRESH, bedW: bed, bedD: bed, route: "stl", t: ja });
const bedAlert = (p: Design, bed: number) =>
  buildAlerts(fig(p, bed), { isLit: false, bedRules: true, bedW: bed, bedD: bed, t: ja }).find((a) => a.key === "bed");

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
// On a 100mm bed the post and the rings overflow at any height: the hint may not read as if a lower
// body cleared the warning.
{
  const a = bedAlert(design("egg", 150), 100);
  if (!a?.hint) bad("egg h150 bed100: expected a height hint");
  else if (!a.hint.includes("高さでは直りません")) bad(`egg h150 bed100: hint does not say which parts height cannot fix: ${a.hint}`);
}

console.log(fail ? `\n${fail} FAIL` : "\n0 FAIL");
process.exit(fail ? 1 : 0);
