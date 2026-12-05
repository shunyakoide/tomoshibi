/**
 * Plain functions, no React — the state they need arrives as arguments and the state they change
 * goes back through an `apply` callback, so the caller keeps owning it.
 *
 * Named `kit.ts` rather than `exports.ts`: "export" already means something else on every line.
 */
import type * as THREE from "three";
import { maxRadius } from "../geometry.ts";
import { printParts, ribRange, type PartKey } from "../parts.ts";
import { buildSTL, zipBundle, downloadFile } from "../io/stl.ts";
import { paperPDF, washiPDF } from "../papercraft.ts";
import { BUILD_ROUTES } from "../buildRoute.ts";
import { serializeState, parseImport, STORAGE_KEY, FRESH, type SavedState } from "./persist.ts";
import { WASHI_PDF } from "../config.ts";
import type { T } from "../i18n.ts";
import type { Design, Route } from "../types.ts";

// File name per non-rib part. Keyed by `PartKey`, so a part added to `printParts` fails the build
// here until it has a file. Koma and post are printed twice — the name says so.
export const STL_FILE: Record<Exclude<PartKey, "rib">, string> = {
  koma: "tomoshibi_koma_print2.stl",
  stand: "tomoshibi_stand_column_print2.stl",
  board: "tomoshibi_stand_base.stl",
  ringBot: "tomoshibi_ring_bottom.stl",
  ringTop: "tomoshibi_ring_top.stl",
};

type Files = Record<string, Uint8Array>;

/** Every printed part as STL bytes. */
function stlFiles(p: Design, nRibs: number): Files {
  const parts = printParts(p, ribRange(nRibs));
  // Rib file layout. Spiral: one rib per file (tomoshibi_rib_01.stl …), placeable individually in
  // the slicer. Otherwise the ribs are identical and go in one file, side by side (print one,
  // duplicate it).
  const w = maxRadius(p) + 12;
  const ribs = parts.filter((x) => x.key === "rib");
  for (const r of ribs) r.geo.translate(p.spiral ? 0 : r.k * w, p.tabLen, p.boardT / 2);
  const files: Files = {};
  const add = (name: string, geos: THREE.BufferGeometry[]) => { files[name] = new Uint8Array(buildSTL(geos)); };
  if (p.spiral) for (const r of ribs) add(`tomoshibi_rib_${String(r.k + 1).padStart(2, "0")}.stl`, [r.geo]);
  else add(`tomoshibi_ribs_x${nRibs}.stl`, ribs.map((r) => r.geo));
  for (const x of parts) if (x.key !== "rib") add(STL_FILE[x.key], [x.geo]);
  return files;
}

// The washi template rides in both ZIPs, cut for the mold the route makes, in the UI's language.
// A PDF, so it prints at 100%; and unlike the parts it cannot be re-derived from the STLs.
const washi = (s: SavedState, t: T) => washiPDF(BUILD_ROUTES[s.route].mold(s.p, s.matT),
  { side: s.washiSide, end: s.washiEnd }, undefined, t);

/** A row of the list shown under the download button. `what` is the UI string after the name. */
export type KitFile = { name: string; what: string };

/**
 * What each route downloads: the ZIP's name, the files built into it, and the list the panel shows
 * of them. One table, so the list cannot name a file the ZIP does not hold (`check:paper` holds the
 * two together). A `*` in a listed name stands for the files it groups.
 */
export const KITS: Record<Route, { zip: string; files: (s: SavedState, nRibs: number, t: T) => Files; list: KitFile[] }> = {
  stl: {
    zip: "tomoshibi_kit.zip",
    // The config JSON rides along so the ZIP is itself a design backup — the WHOLE record, through
    // the same serializer as 「バックアップを保存」, so a restore from the ZIP loses no setting.
    files: (s, nRibs, t) => ({
      ...stlFiles(s.p, nRibs),
      "tomoshibi_config.json": new TextEncoder().encode(serializeState(s)),
      [WASHI_PDF]: washi(s, t),
    }),
    list: [
      { name: "tomoshibi_*.stl", what: " — 羽根板・コマ・土台・口輪" },
      { name: WASHI_PDF, what: " — 和紙の型紙(原寸で印刷)" },
      { name: "tomoshibi_config.json", what: " — 設計のバックアップ" },
    ],
  },
  paper: {
    zip: "tomoshibi_katagami.zip",
    files: (s, _nRibs, t) => ({
      "tomoshibi_katagami_a4.pdf": paperPDF(s.p, s.matT, undefined, t),
      [WASHI_PDF]: washi(s, t),
    }),
    // The hoops are new to this document, and a ZIP that is "the template" says nothing about what
    // is in it.
    list: [
      { name: "tomoshibi_katagami_a4.pdf", what: " — 型紙(羽根板・コマ・口輪)" },
      { name: WASHI_PDF, what: " — 和紙の型紙(原寸で印刷)" },
    ],
  },
};

/** The kit for the route `s` is on, as one ZIP download. */
export function downloadKit(s: SavedState, nRibs: number, t: T): void {
  const kit = KITS[s.route];
  zipBundle(kit.files(s, nRibs, t), kit.zip);
}

/**
 * The design as JSON — localStorage is a volatile cache, this file is the backup. Same schema as the
 * config.json inside the ZIP.
 */
export function exportDesign(s: SavedState): void {
  downloadFile(serializeState(s), "tomoshibi_design.json", "application/json");
}

/**
 * The standalone export, or the config.json out of the ZIP. parseImport sanitizes, so broken / old
 * / hand-edited values fall back safely rather than breaking geometry.
 */
export function importDesign(file: File | undefined, t: T, apply: (s: SavedState) => void): void {
  if (!file) return;
  const reader = new FileReader();
  const fail = () => window.alert(t("設計ファイルを読み込めませんでした(JSON が壊れています)。"));
  reader.onload = () => {
    const s = parseImport(String(reader.result));
    if (!s) return fail();
    apply(s);
  };
  reader.onerror = fail;
  reader.readAsText(file);
}

/** Back to the defaults, localStorage included. `apply` runs only if the confirm is accepted. */
export function resetAll(t: T, apply: (s: SavedState) => void): void {
  if (!window.confirm(t("すべての設定を初期状態に戻します。よろしいですか?"))) return;
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* continue even if storage is disabled */ }
  // The WHOLE state, and `FRESH` is the whole state by definition. A `Pick` of five fields left
  // `matT`, `washiSide` and `washiEnd` standing while the dialog promised すべて — a reset design
  // whose washi PDF was still cut to the allowances you set before it. And the removeItem above
  // cannot cover for that: the next state change re-runs useAutosave, which writes the survivors
  // straight back under the same key. Resetting is what apply does; removeItem only handles closing
  // the tab immediately after. Spelling the fields out here again is what let them drift the first
  // time, so this file no longer knows any default.
  apply(FRESH);
}
