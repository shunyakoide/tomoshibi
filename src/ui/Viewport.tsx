/**
 * `tabs` and `overlay` are SLOTS. The overlay is `SectionEditor` or `PagePreview`, which between
 * them read eight pieces of state this component has no use for; taking them as elements keeps that
 * state in the studio, where it lives, instead of drilling it through a shell.
 *
 * Rendered unconditionally, lit included. Gate it on anything and the WebGL context is destroyed and
 * recreated on every toggle, against a browser cap of about sixteen.
 */
import { AlertColumn } from "./Alerts.tsx";
import { vpBg, useT } from "./theme.ts";
import type { AlertItem } from "../studio/derived.ts";

export default function Viewport({
  mainRef, mountRef, isLit, narrow, maxDia, height, glError, chipTxt, tabs, overlay, alerts,
}: {
  mainRef: React.Ref<HTMLElement>; mountRef: React.Ref<HTMLDivElement>;
  isLit: boolean; narrow: boolean; maxDia: number; height: number;
  glError: string | null; chipTxt: string;
  tabs: React.ReactNode; overlay: React.ReactNode; alerts: AlertItem[];
}) {
  const t = useT();
  return (
    // The pane has no share of the screen — it has everything the sheet is not using, lit included.
    <main ref={mainRef} className="relative min-w-0 min-h-0 flex-auto h-auto">
      {/* The gradient stays a style: a VALUE that follows `isLit`, ninety characters of punctuation
          as an arbitrary class. */}
      <div ref={mountRef} className="absolute inset-0"
        style={{ background: vpBg(isLit), transition: "background 0.3s" }} />
      {overlay}

      {glError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-10 p-24
          text-center pointer-events-none">
          <div className="text-md font-semibold text-dark-warn">{t("⚠ 3Dプレビューを初期化できませんでした")}</div>
          <div className="text-sm font-mono text-dark-text wrap-break-word">{glError}</div>
          <div className="text-sm text-dark-faint">
            {t("お使いのブラウザで WebGL が無効の可能性があります。STLの生成・DLは引き続き利用できます。")}
          </div>
        </div>
      )}

      {tabs}

      {/* Dimension chip (always live). Tighter to the corner on a phone: at 375px the tab strip
          reaches far enough right that the readout printed through it. Right-aligned either way, so
          it reads as a status line rather than a control. */}
      <div className="absolute top-24 right-24 text-base max-narrow:top-10 max-narrow:right-12 max-narrow:text-sm
        font-mono tracking-sm text-right pointer-events-none" style={{ color: chipTxt }}>
        ⌀{maxDia} × H{height} mm
      </div>

      {/* On a phone it is a strip below the viewport instead — see `alertBar`. */}
      {!narrow && <AlertColumn alerts={alerts} />}

      {isLit && (
        <div className="absolute bottom-20 left-20 font-sans text-sm text-dark-text pointer-events-none">
          {t("鑑賞モード — 編集はタブで「断面」へ")}
        </div>
      )}
    </main>
  );
}
