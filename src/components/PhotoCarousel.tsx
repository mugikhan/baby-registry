import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const navButton =
  "absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ocean shadow-[0_1px_3px_rgb(15_76_110/0.35)] outline-none hover:bg-white focus-visible:ring-3 focus-visible:ring-ocean/50";

/** isBroken catches an image that failed before hydration attached onError. */
export function isBroken(img: HTMLImageElement | null): boolean {
  return img !== null && img.complete && img.naturalWidth === 0;
}

/** PhotoCarousel shows one or more photos in a swipeable 4:3 frame. */
export function PhotoCarousel({
  title,
  sources,
  onFail,
}: {
  title: string;
  sources: string[];
  onFail: (src: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const previousButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);
  const last = sources.length - 1;
  const current = Math.min(index, last);
  const focusAtEnd = useRef(false);

  // The pressed button unmounts at an end, so hand focus to the other one.
  useEffect(() => {
    if (!focusAtEnd.current) return;
    if (current === last) previousButton.current?.focus({ preventScroll: true });
    else if (current === 0) nextButton.current?.focus({ preventScroll: true });
    else return;
    focusAtEnd.current = false;
  }, [current, last]);

  function syncIndex() {
    const el = track.current;
    if (el && el.clientWidth > 0) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  }

  function go(step: number) {
    const el = track.current;
    if (!el) return;
    const target = Math.max(0, Math.min(current + step, last));
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    focusAtEnd.current = target === 0 || target === last;
    el.scrollTo({ left: target * el.clientWidth, behavior: smooth ? "smooth" : "auto" });
  }

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={`Photos of ${title}`}
      className="relative aspect-[4/3] w-full overflow-hidden rounded-[6px] bg-white"
    >
      <div
        ref={track}
        tabIndex={0}
        onScroll={syncIndex}
        className="flex size-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:ring-3 focus-visible:ring-ocean/50 focus-visible:outline-none focus-visible:ring-inset"
      >
        {sources.map((src, position) => (
          <div
            key={src}
            role="group"
            aria-roledescription="slide"
            aria-label={`Photo ${position + 1} of ${sources.length}`}
            className="size-full shrink-0 snap-center"
          >
            <img
              ref={(img) => {
                if (isBroken(img)) onFail(src);
              }}
              src={src}
              alt=""
              width={1200}
              height={900}
              loading="lazy"
              decoding="async"
              onError={() => onFail(src)}
              className="size-full object-contain"
            />
          </div>
        ))}
      </div>
      {sources.length > 1 ? (
        <>
          {current > 0 ? (
            <button
              ref={previousButton}
              type="button"
              aria-label="Previous photo"
              onClick={() => go(-1)}
              className={`${navButton} left-1`}
            >
              <ChevronLeft aria-hidden="true" className="size-6" />
            </button>
          ) : null}
          {current < last ? (
            <button
              ref={nextButton}
              type="button"
              aria-label="Next photo"
              onClick={() => go(1)}
              className={`${navButton} right-1`}
            >
              <ChevronRight aria-hidden="true" className="size-6" />
            </button>
          ) : null}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-white/90 px-2 py-1.5"
          >
            {sources.map((src, position) => (
              <span
                key={src}
                data-dot=""
                data-active={position === current}
                className="h-2 w-2 rounded-full bg-ocean/30 motion-safe:transition-[width,background-color] motion-safe:duration-200 data-[active=true]:w-4 data-[active=true]:bg-ocean"
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
