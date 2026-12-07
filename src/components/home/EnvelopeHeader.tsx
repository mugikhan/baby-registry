import { useEffect, useState } from "react";
import { CalendarHeart } from "lucide-react";
import { Fillable } from "@/components/home/Placeholder";
import { daysToGo, formatEventDate, type HeadingSection, type Stamp } from "@/lib/home-page";

const OPENED_KEY = "envelope-opened:v1";

type EnvelopeHeaderProps = {
  title: string;
  section: HeadingSection;
  preview: boolean;
  replay?: boolean;
};

function shouldOpen({ motion, replay }: { motion: boolean; replay: boolean }): boolean {
  if (!motion || typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (replay) return true;
  try {
    return window.localStorage.getItem(OPENED_KEY) === null;
  } catch {
    return false;
  }
}

function rememberOpened() {
  try {
    window.localStorage.setItem(OPENED_KEY, String(Date.now()));
  } catch {
    // Private mode blocks storage; the envelope then opens on each visit.
  }
}

function StampPicture({ stamp, preview }: { stamp: Stamp; preview: boolean }) {
  switch (stamp.kind) {
    case "emoji":
      return <span className="envelope-stamp-emoji">{stamp.emoji}</span>;
    case "photo":
      return (
        <img
          src={`${preview ? "/api/admin/img" : "/img"}/${stamp.key}`}
          alt=""
          className="size-full object-cover"
        />
      );
    default: {
      const _exhaustive: never = stamp;
      return _exhaustive;
    }
  }
}

function PostageStamp({ stamp, preview }: { stamp: Stamp; preview: boolean }) {
  return (
    <div aria-hidden="true" className="envelope-stamp-cluster">
      <div className="envelope-stamp">
        <div className="envelope-stamp-face">
          <StampPicture stamp={stamp} preview={preview} />
        </div>
      </div>
    </div>
  );
}

/** EnvelopeHeader renders the page heading as a letter rising from an airmail envelope. */
export function EnvelopeHeader({ title, section, preview, replay = false }: EnvelopeHeaderProps) {
  const [opening, setOpening] = useState(
    () => (replay || !preview) && shouldOpen({ motion: section.motion, replay }),
  );
  const [now] = useState(() => new Date());
  const Title = preview ? "div" : "h1";
  const countdown = section.date ? daysToGo(section.date, now) : null;

  useEffect(() => {
    if (opening && !preview) rememberOpened();
  }, [opening, preview]);

  return (
    <div className="pt-3 pb-2">
      <div
        className={`envelope ${opening ? "envelope--opening" : ""}`}
        onAnimationEnd={(event) => {
          if (event.animationName === "envelope-settle") setOpening(false);
        }}
      >
        <div aria-hidden="true" className="envelope-back" />
        <svg
          aria-hidden="true"
          className="envelope-flap"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <polygon points="0,0 100,0 50,100" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="envelope-letter">
          <Title className="envelope-title">
            <Fillable value={title} placeholder="Page heading" preview={preview} />
          </Title>
          {section.subtitle || preview ? (
            <p className="mt-2 text-[18px] leading-snug text-ocean-muted">
              <Fillable value={section.subtitle} placeholder="Description" preview={preview} />
            </p>
          ) : null}
        </div>
        <div className="envelope-pocket">
          <svg
            aria-hidden="true"
            className="envelope-folds"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <path d="M0 100 L50 42 L100 100" vectorEffect="non-scaling-stroke" />
          </svg>
          <PostageStamp stamp={section.stamp} preview={preview} />
          {section.date || preview ? (
            <p className="envelope-date">
              <Fillable value={section.date ?? ""} placeholder="Shower date" preview={preview}>
                {(value) => formatEventDate(value)}
              </Fillable>
            </p>
          ) : null}
          {countdown ? (
            <p className="mt-1 flex items-center gap-2 text-[16px] font-semibold text-ocean">
              <CalendarHeart aria-hidden="true" className="size-5 shrink-0" />
              <span className="tabular-nums">{countdown}</span>
            </p>
          ) : null}
          {section.eyebrow ? <p className="envelope-label">{section.eyebrow}</p> : null}
        </div>
      </div>
    </div>
  );
}
