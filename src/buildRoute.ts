/**
 * What each build route makes, and how the app treats it. Callers ask here rather than comparing
 * `route` strings, so the mold a route cuts, the washi panel cut for it and the view that shows it
 * cannot disagree between files. At the root beside `parts.ts`: `studio/`, `three/` and `guide/` all
 * read it. Pure: no React, no DOM.
 */
import { A4, layout, adviceLines, paperP, paperParts, washiParts, type Overflow } from "./papercraft.ts";
import type { WashiOpts } from "./geometry.ts";
import type { T } from "./i18n.ts";
import type { Design, Route } from "./types.ts";

export type BuildRoute = {
  /**
   * The design this route actually makes. Cardboard sets the board to the measured material and can
   * clamp the rib count, so the washi panel, the pull-out check and the assembly view read this, not
   * the design on screen.
   */
  mold: (p: Design, matT: number) => Design;
  /**
   * The mold is 3D-printed: a print bed constrains it and the print view is a scene. Otherwise the
   * output is an A4 template, and the print view is that document.
   */
  printed: boolean;
};

export const BUILD_ROUTES: Record<Route, BuildRoute> = {
  stl: { mold: (p) => p, printed: true },
  paper: { mold: paperP, printed: false },
};

/**
 * Every part of the templates this route ships that no orientation fits across the sheet. `layout`
 * splits pages downward only, so such a part is clipped with no seam and nothing on screen: this
 * names the part and the overhang.
 */
export function templateOverflow(p: Design, matT: number, opts: WashiOpts, route: Route, t: T): Overflow[] {
  const r = BUILD_ROUTES[route];
  const out: Overflow[] = [];
  if (!r.printed) out.push(...layout(paperParts(p, matT, t).parts, A4, adviceLines(t)).over);
  // The washi template rides along on both routes, cut for the mold that route makes.
  out.push(...layout(washiParts(r.mold(p, matT), opts, t).parts, A4, adviceLines(t)).over);
  return out;
}
