import type { CSSProperties } from "react";
import { StorkBird } from "@/components/StorkDelivery";

type SkyStyle = CSSProperties & Record<`--${string}`, string>;

const CLOUD_SHAPES = [
  "M14 46C4 46 2 34 11 31C9 20 22 13 31 20C35 7 56 4 64 16C71 8 87 10 89 22C100 19 110 28 106 37C114 39 113 46 106 46Z",
  "M10 46C2 46 1 37 8 35C8 27 18 23 25 27C30 16 46 15 52 24C59 19 70 22 71 31C79 30 84 37 80 42C84 44 83 46 80 46Z",
  "M18 46C8 46 6 36 14 33C13 26 21 22 27 25C32 12 52 9 61 20C70 14 82 18 84 28C88 22 100 24 101 33C110 33 114 41 108 46Z",
] as const;

type Cloud = { shape: 0 | 1 | 2; x: string; y: string; w: number; sway: string; time: string };

const FAR: readonly Cloud[] = [
  { shape: 1, x: "0", y: "18vh", w: 90, sway: "0", time: "-20s" },
  { shape: 2, x: "0", y: "52vh", w: 70, sway: "0", time: "-95s" },
  { shape: 0, x: "0", y: "84vh", w: 100, sway: "0", time: "-160s" },
  { shape: 1, x: "0", y: "122vh", w: 80, sway: "0", time: "-55s" },
];

const MID: readonly Cloud[] = [
  { shape: 2, x: "3vw", y: "36vh", w: 150, sway: "46px", time: "-6s" },
  { shape: 0, x: "84vw", y: "12vh", w: 170, sway: "-38px", time: "-19s" },
  { shape: 1, x: "88vw", y: "68vh", w: 130, sway: "32px", time: "-31s" },
  { shape: 0, x: "-2vw", y: "96vh", w: 140, sway: "40px", time: "-12s" },
  { shape: 2, x: "86vw", y: "128vh", w: 150, sway: "-44px", time: "-27s" },
];

const NEAR: readonly Cloud[] = [
  { shape: 0, x: "-5vw", y: "62vh", w: 260, sway: "36px", time: "-9s" },
  { shape: 2, x: "89vw", y: "92vh", w: 240, sway: "-30px", time: "-23s" },
  { shape: 1, x: "-4vw", y: "150vh", w: 220, sway: "28px", time: "-4s" },
];

function CloudShape({ cloud, className }: { cloud: Cloud; className: string }) {
  const style: SkyStyle = {
    left: cloud.x,
    top: cloud.y,
    width: `${cloud.w}px`,
    "--sway": cloud.sway,
    "--offset": cloud.time,
  };
  return (
    <svg viewBox="0 0 120 50" className={`sky-cloud ${className}`} style={style}>
      <use href={`#sky-cloud-${cloud.shape}`} y="3" fill="#b6d3e8" />
      <use href={`#sky-cloud-${cloud.shape}`} fill="#ffffff" />
    </svg>
  );
}

function SkyStork() {
  return (
    <svg viewBox="82 -2 106 80" className="sky-traveller sky-stork" fill="none">
      <StorkBird wingClassName="sky-stork-wing" />
      <path d="M183 49L180 56" stroke="#0f4c6e" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M180 56C192 58 195 72 188 76C184 78 176 78 172 76C165 72 168 58 180 56Z"
        fill="#dcc398"
        stroke="#0f4c6e"
        strokeWidth="1.8"
      />
      <path d="M170 68H190" stroke="#c8402f" strokeWidth="3" strokeDasharray="3 3" />
    </svg>
  );
}

function SkyPlane() {
  return (
    <svg viewBox="-150 -6 214 46" className="sky-traveller sky-plane" fill="none">
      <path
        d="M-146 30C-110 2-78 40-44 22C-24 12-14 14 2 18"
        stroke="url(#sky-trail-fade)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="1 7"
      />
      <path
        d="M2 18L62 2L24 24Z"
        fill="#ffffff"
        stroke="#0f4c6e"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M24 24L62 2L32 32Z"
        fill="#ebdcbe"
        stroke="#0f4c6e"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M10 18.5L56 5" stroke="#c8402f" strokeWidth="2.5" strokeDasharray="4 4" />
    </svg>
  );
}

const BAND: readonly Cloud[] = [
  { shape: 1, x: "-6vw", y: "0.5rem", w: 110, sway: "24px", time: "-8s" },
  { shape: 2, x: "30vw", y: "0.25rem", w: 80, sway: "-16px", time: "-21s" },
  { shape: 0, x: "-12vw", y: "21rem", w: 130, sway: "20px", time: "-14s" },
  { shape: 2, x: "82vw", y: "20rem", w: 130, sway: "-22px", time: "-3s" },
];

function SkyDefs() {
  return (
    <svg width="0" height="0" className="absolute">
      <defs>
        <linearGradient id="sky-trail-fade" x1="-150" x2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#0f4c6e" stopOpacity="0" />
          <stop offset="1" stopColor="#0f4c6e" stopOpacity="0.6" />
        </linearGradient>
      </defs>
      {CLOUD_SHAPES.map((d, i) => (
        <symbol key={d} id={`sky-cloud-${i}`} viewBox="0 0 120 50">
          <path d={d} />
        </symbol>
      ))}
    </svg>
  );
}

function HeaderBand() {
  return (
    <div className="sky-band">
      {BAND.map((cloud) => (
        <CloudShape key={cloud.y} cloud={cloud} className="sky-cloud-sway" />
      ))}
      <div className="sky-route sky-route-band">
        <div className="sky-bob">
          <SkyPlane />
        </div>
      </div>
    </div>
  );
}

function DesktopSky() {
  return (
    <div className="sky">
      <div className="sky-layer sky-layer-far">
        {FAR.map((cloud) => (
          <CloudShape key={cloud.y} cloud={cloud} className="sky-cloud-cross" />
        ))}
      </div>
      <div className="sky-layer sky-layer-mid">
        {MID.map((cloud) => (
          <CloudShape key={cloud.y} cloud={cloud} className="sky-cloud-sway" />
        ))}
      </div>
      <div className="sky-route sky-route-stork">
        <div className="sky-bob">
          <SkyStork />
        </div>
      </div>
      <div className="sky-route sky-route-plane">
        <div className="sky-bob">
          <SkyPlane />
        </div>
      </div>
      <div className="sky-layer sky-layer-near">
        {NEAR.map((cloud) => (
          <CloudShape key={cloud.y} cloud={cloud} className="sky-cloud-sway" />
        ))}
      </div>
    </div>
  );
}

/** DriftingSky paints a cloud band behind the phone header and a parallax sky on desktop. */
export function DriftingSky() {
  return (
    <div aria-hidden="true">
      <SkyDefs />
      <HeaderBand />
      <DesktopSky />
    </div>
  );
}
