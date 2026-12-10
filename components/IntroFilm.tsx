"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const IDLE_MS = 7000;

/**
 * The 36-second explainer. If a visitor lands and does nothing for a few
 * seconds, the page fades and the film plays (muted, as browsers require for
 * autoplay). Any click, key or tap before then cancels it; it never plays
 * twice in one visit, and "Watch the film" brings it back on demand.
 */
export function IntroFilm() {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const close = useCallback(() => {
    setShown(false);
    window.setTimeout(() => setOpen(false), 400);
  }, []);

  const play = useCallback(() => {
    setOpen(true);
    window.requestAnimationFrame(() => setShown(true));
  }, []);

  // Autoplay once, only for a visitor who has not touched anything yet.
  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem("covered-film") === "1";
    } catch {
      // Storage can be blocked; the film still works without it.
    }
    if (seen) return;
    const events = ["pointerdown", "keydown", "touchstart", "wheel"] as const;
    const cancel = () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, cancel));
    };
    const timer = window.setTimeout(() => {
      cancel();
      try {
        window.sessionStorage.setItem("covered-film", "1");
      } catch {
        // ignore
      }
      play();
    }, IDLE_MS);
    events.forEach((e) => window.addEventListener(e, cancel, { passive: true }));
    return cancel;
  }, [play]);

  useEffect(() => {
    if (!open) return;
    const v = videoRef.current;
    if (v) {
      v.currentTime = 0;
      void v.play().catch(() => close());
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  return (
    <>
      <button
        type="button"
        onClick={play}
        className="fixed bottom-3 left-4 z-20 hidden cursor-pointer items-center gap-1.5 text-sm text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 sm:inline-flex"
      >
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.2v9.6L10.5 6z" fill="currentColor" /></svg>
        Watch the film
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Covered, a 36-second film"
          onClick={close}
          className={`fixed inset-0 z-50 flex items-center justify-center bg-[#f9f9f9] transition-opacity duration-500 ${shown ? "opacity-100" : "opacity-0"}`}
        >
          <video
            ref={videoRef}
            src="/intro.mp4"
            muted
            playsInline
            preload="auto"
            onEnded={close}
            className="max-h-full max-w-full"
          />
          <button
            type="button"
            onClick={close}
            className="absolute right-5 top-4 cursor-pointer rounded-full bg-white/90 px-3.5 py-1.5 text-sm text-foreground shadow-sm ring-1 ring-black/10 hover:bg-white"
          >
            Skip
          </button>
        </div>
      )}
    </>
  );
}
