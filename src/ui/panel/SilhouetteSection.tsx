/** The one shape row that is a slider rather than a ◇ on the drawing: the body's height. */
import { ScrubRow, SectionLabel, type DragState } from "../controls.tsx";
import { useT } from "../theme.ts";
import { SIL_ROWS } from "../../config.ts";
import { silhouetteFloors } from "../../pts.ts";
import type { Design } from "../../types.ts";

export default function SilhouetteSection({ p, setP, drag, setDrag }: {
  p: Design; setP: React.Dispatch<React.SetStateAction<Design>>;
} & DragState) {
  const t = useT();
  return (
    <div className="mb-20">
      <SectionLabel title="シルエット" hint="ドラッグ / 値クリックで入力" />
      {SIL_ROWS.map((r) => (
        <ScrubRow key={r.key} drag={drag} setDrag={setDrag}
          cfg={{ ...r, value: p[r.key], onChange: (v) => setP((o) => {
            // The neck floor is millimetres, so a shorter body can put the ◇ under it: carry them out.
            const n = { ...o, [r.key]: v };
            return { ...n, pts: silhouetteFloors(n.pts, n.height) };
          }) }} />
      ))}
      <div className="text-sm leading-[1.5] text-fine pt-2 pb-4">
        {t("首の高さ・張り出しは断面図の◇(最外の制御点)を上下/左右にドラッグ")}
      </div>
    </div>
  );
}
