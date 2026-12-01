import { useEffect, type RefObject } from "react";

/** sheetClass is the shared bottom-sheet look; the inset vars come from useKeyboardInset. */
export const sheetClass =
  "fixed inset-x-0 top-auto bottom-[var(--keyboard-inset,0px)] m-0 max-h-[min(90dvh,calc(var(--visible-height,100dvh)-1.5rem))] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[10px] border-0 bg-sand p-5 pb-[max(2rem,env(safe-area-inset-bottom))] text-ink shadow-[0_-1px_2px_rgb(15_76_110/0.25)] backdrop:bg-ink/50";

/**
 * useKeyboardInset lifts an open bottom sheet above the on-screen keyboard.
 * Fixed elements anchor to the layout viewport, which the keyboard does not shrink on iOS.
 */
export function useKeyboardInset(ref: RefObject<HTMLElement | null>, open: boolean) {
  useEffect(() => {
    const sheet = ref.current;
    const viewport = window.visualViewport;
    if (!open || !sheet || !viewport) return;

    const revealFocused = () => {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && sheet.contains(focused)) {
        focused.scrollIntoView({ block: "nearest" });
      }
    };
    const update = () => {
      const hidden = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      sheet.style.setProperty("--keyboard-inset", `${Math.round(hidden)}px`);
      sheet.style.setProperty("--visible-height", `${Math.round(viewport.height)}px`);
      revealFocused();
    };

    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    // An open keyboard does not resize when focus moves between fields.
    sheet.addEventListener("focusin", revealFocused);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      sheet.removeEventListener("focusin", revealFocused);
      sheet.style.removeProperty("--keyboard-inset");
      sheet.style.removeProperty("--visible-height");
    };
  }, [ref, open]);
}
