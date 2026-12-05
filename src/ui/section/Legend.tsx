/**
 * The ◇ handles are the least discoverable part of the app, so the marks are REDRAWN here in the
 * same shapes and colours as on the canvas rather than described in words, and the content follows
 * `editMode`: in curve-adjust mode the `+` ghosts are hidden and the point itself does not move,
 * which reads as a bug unless it is said out loud.
 */
import React, { useState } from "react";
import { useT } from "../theme.ts";
import { C } from "./palette.ts";
import type { EditMode } from "../pointEdit.ts";

// One canvas mark at legend size (18×18 box, centred on 9,9).
function Glyph({ kind, accent }: { kind: GlyphKind; accent: string }) {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" className="block flex-none">
      {kind === "pt" && ( // control point ◇
        <rect x="4" y="4" width="10" height="10" rx="2" transform="rotate(45 9 9)"
          fill={accent} stroke={accent} strokeWidth="2" />
      )}
      {kind === "sel" && ( // control point ◇ with the selection ring
        <>
          <circle cx="9" cy="9" r="8" fill="none" stroke={C.bound} strokeWidth="1.3" strokeDasharray="3 3" />
          <rect x="5.5" y="5.5" width="7" height="7" rx="1.5" transform="rotate(45 9 9)"
            fill={accent} stroke={accent} strokeWidth="1.6" />
        </>
      )}
      {kind === "add" && ( // add-point ghost (+)
        <>
          <circle cx="9" cy="9" r="8" fill={C.handleFill} stroke={C.bound} strokeWidth="1.3" strokeDasharray="2.5 2.5" />
          <path d="M5.5 9H12.5M9 5.5V12.5" stroke={C.bound} strokeWidth="1.7" />
        </>
      )}
      {kind === "top" && ( // body-height handle (●)
        <circle cx="9" cy="9" r="5.5" fill={C.handleFill} stroke={accent} strokeWidth="2" />
      )}
      {kind === "tangent" && ( // tangent handle: direction line + grab circle
        <>
          <path d="M2 16L11 7" stroke={C.bound} strokeWidth="1.4" />
          <circle cx="13" cy="5" r="4" fill="#eef7f0" stroke={C.bound} strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

/** The marks the legend redraws at legend size — the same shapes the canvas uses. */
type GlyphKind = "pt" | "sel" | "add" | "top" | "tangent";

// The verb is its own column rather than folded into the sentence: it is the difference between the
// marks (drag vs click), so it is what you scan for.
const LEGEND: Record<EditMode, { title: string; rows: [GlyphKind, string, string][] }> = {
  move: {
    title: "点の操作",
    rows: [
      ["pt", "ドラッグ", "ふくらみを変える"],
      ["sel", "クリック", "選ぶ → 右パネルで編集"],
      ["add", "クリック", "点を増やす"],
      ["top", "ドラッグ", "火袋の高さ"],
    ],
  },
  curve: {
    title: "カーブ調整中",
    rows: [
      ["tangent", "ドラッグ", "カーブの向き・強さ"],
      ["pt", "—", "点は動きません(「点を動かす」へ)"],
    ],
  },
};

export default function Legend({ accent, editMode, compact }: {
  accent: string; editMode: EditMode; compact: boolean;
}) {
  const t = useT();
  const g = LEGEND[editMode];
  // "→ 右パネルで編集" is a wide-layout fact: a legend that names a panel the layout does not have
  // is worse than no legend.
  const rows: [GlyphKind, string, string][] = compact
    ? g.rows.map(([k, v, d]) => [k, v, k === "sel" ? "選ぶ → 下のバーで編集" : d])
    : g.rows;
  // At 300px wide against a 375px screen the card IS the drawing, so on a phone it is a pill you tap
  // open, at the bottom-left, clear of the openings and the neck it explains.
  const [open, setOpen] = useState(false);
  const shown = !compact || open;
  const pos = compact
    ? "bottom-10 left-10 max-w-[calc(100%-20px)] pointer-events-auto"
    : "top-62 right-16 max-w-300 pointer-events-none";

  return (
    // stopPropagation on the WRAPPER, not only on the pill: in compact the whole panel takes pointer
    // events, and the rows grid sits outside the button, so a thumb landing on the legend's text
    // reached the pane's own pointerdown and cleared the selected ◇ — with the legend parked bottom-
    // left over the drawing, exactly where a thumb rests.
    <div onPointerDown={(e) => { if (compact) e.stopPropagation(); }}
      className={`absolute ${pos} rounded-lg font-sans bg-glass border border-faintest backdrop-blur-[2px] `
        + (shown ? "pt-9 px-12 pb-10" : "p-0")}>
      {compact ? (
        // The pill and the card's heading are one element, so the title does not move when it opens.
        // The wrapper stops the pointerdown for the whole panel, this button included.
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open}
          className={"flex items-center gap-7 min-h-34 bg-transparent border-none cursor-pointer font-sans "
            + "text-xs font-bold tracking-md text-fine " + (shown ? "pt-0 px-0 pb-6" : "py-0 px-12")}>
          <Glyph kind="pt" accent={accent} />
          {t(g.title)}
          <span aria-hidden="true" className="text-faintest">{open ? "▾" : "▸"}</span>
        </button>
      ) : (
        <div className="mb-6 text-xs font-bold tracking-md text-fine">
          {t(g.title)}
        </div>
      )}
      {shown && (
      <div className="grid grid-cols-[18px_auto_1fr] gap-x-8 gap-y-5 items-center">
        {rows.map(([kind, verb, desc]) => (
          <React.Fragment key={kind + verb}>
            <Glyph kind={kind} accent={accent} />
            <span className="text-xs font-semibold text-fine whitespace-nowrap">{t(verb)}</span>
            <span className="text-sm text-text leading-xs">{t(desc)}</span>
          </React.Fragment>
        ))}
      </div>
      )}
    </div>
  );
}
