/**
 * The CTA for the current mode, pinned at the BOTTOM on both layouts. The summary beside it is
 * dropped on a phone, where the sheet's bar carries it: `peek` is measured from that bar ALONE, so
 * this footer sits below the sheet's own edge and is clipped until the sheet is pulled up.
 */
import { CTA } from "../controls.tsx";
import KitNote, { type KitNoteState } from "./KitNote.tsx";
import { useT } from "../theme.ts";
import { routeHref } from "../../studio/route.ts";
import { KITS } from "../../studio/kit.ts";
import { BUILD_ROUTES } from "../../buildRoute.ts";
import type { Route } from "../../types.ts";

export default function PanelFooter({
  narrow, isPrint, route, goPrint, maxDia, ribLen, topOpen, botOpen, ribFits, bedRules,
  kitNote, setKitNote, onGuide, onDownload,
}: {
  narrow: boolean; isPrint: boolean; route: Route; goPrint: () => void;
  maxDia: number; ribLen: number; topOpen: number; botOpen: number;
  ribFits: boolean; bedRules: boolean;
  kitNote: KitNoteState; setKitNote: React.Dispatch<React.SetStateAction<KitNoteState>>;
  onDownload: () => void; onGuide: () => void;
}) {
  const t = useT();
  const toggle = () => setKitNote((v) => (v === "open" ? "shut" : "open"));
  const download = () => { onDownload(); setKitNote("open"); };
  // The same table the ZIP is built from (`KITS`), so the list cannot name a file it does not hold.
  const list = KITS[route].list.map((f) => (
    <li key={f.name}><span className="font-mono">{f.name}</span>{t(f.what)}</li>
  ));
  return (
    <div className="flex-none border-t border-edge px-20 pt-16 pb-18
      max-narrow:px-14 max-narrow:pt-10 max-narrow:pb-12">
      {!narrow && (
      <div className="grid grid-cols-[auto_1fr] gap-x-12 gap-y-5 text-base mb-14">
        <span className="text-fine">{t("最大径")}</span>
        <span className="font-mono font-semibold text-right">⌀{maxDia} mm</span>
        <span className="text-fine">{t("羽根板の全長")}</span>
        <span className={`font-mono font-semibold text-right${!bedRules || ribFits ? "" : " text-warn"}`}>
          {ribLen} mm
        </span>
        <span className="text-fine">{t("上下の開口(半径)")}</span>
        <span className="font-mono font-semibold text-right">{topOpen} / {botOpen} mm</span>
      </div>
      )}

      {!isPrint ? (
        <CTA label="印刷・書き出しへ進む →" outline onClick={goPrint} />
      ) : BUILD_ROUTES[route].printed ? (
        <>
          <CTA label="STL 書き出し" onClick={download} />
          {/* Miss this and you print half a mold: koma and posts are identical top and bottom, so
              the kit carries one of each. */}
          <KitNote warn={<>{t("コマ・柱は各1つ。スライサーで")}<strong>{t("2つに複製")}</strong></>}
            state={kitNote} onToggle={toggle} t={t}>{list}</KitNote>
        </>
      ) : (
        <>
          <CTA label="型紙 ZIP をダウンロード (A4 原寸)" onClick={download} />
          {/* A PDF is already A4 at exact size, so the printer's own scaling is the only way to
              lose it: hence the one line that is not folded away. */}
          <KitNote warn={<><strong>{t("原寸 100% で印刷")}</strong>{t("(「用紙に合わせる」は不可)")}</>}
            state={kitNote} onToggle={toggle} t={t}>{list}</KitNote>
        </>
      )}
      {/* After the download, not before: until then the next step is the button above. The guide
          picks up exactly where the download leaves off. */}
      {isPrint && kitNote !== null && (
        <a href={routeHref("guide")} className="inline-flex items-center min-h-36 text-sm font-semibold
          text-accent no-underline hover:underline"
          onClick={(e) => { e.preventDefault(); onGuide(); }}>{t("作り方へ進む →")}</a>
      )}
    </div>
  );
}
