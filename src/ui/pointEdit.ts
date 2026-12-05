/**
 * The ◇ editor's own mode. The rules and the edits themselves are `src/pts.ts`'s; the three surfaces
 * that edit a ◇ (`PointCard`, `PointBar`, the drag in `SectionEditor`) call them as `setP(o => op(o, …))`.
 */
import type React from "react";
import { bakeHandles } from "../pts.ts";
import type { Design } from "../types.ts";

/** Which gesture the ◇ handles perform: move the point, or pull its Bézier tangents. */
export type EditMode = "move" | "curve";

/** Entering "curve" bakes the handles once, from whichever surface asked (`bakeHandles`). */
export function makeSetMode(
  setP: React.Dispatch<React.SetStateAction<Design>>,
  setEditMode: (m: EditMode) => void,
) {
  return (m: EditMode) => {
    setEditMode(m);
    if (m === "curve") setP(bakeHandles);
  };
}
