const FLIGHT_PATH = "M-20 34 C40 62 120 58 180 50 C250 40 320 10 384 -24";

/** StorkDelivery draws a stork that drops a swaddled baby onto a cloud above the PIN form. */
export function StorkDelivery({ deliver }: { deliver: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 124"
      className="stork"
      data-stork={deliver ? "deliver" : "rest"}
      fill="none"
    >
      <defs>
        <pattern
          id="stork-chevron"
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-45)"
        >
          <rect width="2" height="8" fill="#0f4c6e" />
          <rect x="4" width="2" height="8" fill="#c8402f" />
        </pattern>
        <clipPath id="stork-swaddle">
          <path d="M180 70C199 73 206 95 197 107C191 114 169 114 163 107C154 95 161 73 180 70Z" />
        </clipPath>
        <mask id="stork-trail" maskUnits="userSpaceOnUse" x="-30" y="-40" width="430" height="120">
          <path
            className="stork-trail-reveal"
            d={FLIGHT_PATH}
            pathLength="1"
            stroke="#fff"
            strokeWidth="6"
          />
        </mask>
      </defs>

      <g fill="#ffffff" className="stork-sky">
        <path d="M40 92a9 9 0 0 1 15-6a12 12 0 0 1 22 4a7 7 0 0 1 1 13H44a7 7 0 0 1-4-11Z" />
        <path d="M286 30a7 7 0 0 1 12-5a10 10 0 0 1 18 3a6 6 0 0 1 1 11h-28a6 6 0 0 1-3-9Z" />
      </g>

      <path
        className="stork-trail"
        d={FLIGHT_PATH}
        mask="url(#stork-trail)"
        stroke="#0f4c6e"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="1 7"
      />

      <path
        className="stork-cloud"
        d="M134 120c-9 0-12-11-4-15c0-11 15-15 22-8c5-11 24-12 30-1c7-8 22-5 23 6c10-1 15 9 9 15c-2 2-4 3-7 3Z"
        fill="#ffffff"
      />

      <g className="stork-carry">
        <g className="stork-bundle">
          <path
            d="M175 72l-7-7c-1-1 0-3 2-3l10 6l10-6c2 0 3 2 2 3l-7 7Z"
            fill="#cdb184"
            stroke="#0f4c6e"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M180 70C199 73 206 95 197 107C191 114 169 114 163 107C154 95 161 73 180 70Z"
            fill="#dcc398"
          />
          <rect
            x="150"
            y="96"
            width="60"
            height="7"
            fill="url(#stork-chevron)"
            clipPath="url(#stork-swaddle)"
          />
          <path
            d="M180 70C199 73 206 95 197 107C191 114 169 114 163 107C154 95 161 73 180 70Z"
            stroke="#0f4c6e"
            strokeWidth="2"
          />
          <circle cx="180" cy="85" r="9" fill="#f7e3cf" stroke="#0f4c6e" strokeWidth="1.5" />
          <g stroke="#0f4c6e" strokeWidth="1.5" strokeLinecap="round">
            <path d="M175.5 85q1.5 1.6 3 0" />
            <path d="M181.5 85q1.5 1.6 3 0" />
          </g>
        </g>

        <g className="stork-bird">
          <StorkBird wingClassName="stork-wing" />
        </g>
      </g>

      <path
        className="stork-heart"
        d="M206 70c-3-3-8-1-6 3l6 6l6-6c2-4-3-6-6-3Z"
        stroke="#0f4c6e"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** StorkBird draws the ocean-ink stork in flight, beak to the right. */
export function StorkBird({ wingClassName }: { wingClassName: string }) {
  return (
    <>
      <path
        d="M84 50L110 46M86 55L110 49"
        stroke="#cdb184"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M104 45L94 41L97 46L92 48L104 49Z"
        fill="#0f4c6e"
        stroke="#0f4c6e"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M103 46C108 36 132 32 150 38C157 40 160 42 164 38L168 36L168 42C160 48 152 54 132 55C114 56 101 52 103 46Z"
        fill="#ffffff"
        stroke="#0f4c6e"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="166" cy="36" r="5.5" fill="#ffffff" stroke="#0f4c6e" strokeWidth="2" />
      <circle cx="167.5" cy="35" r="1.2" fill="#0f4c6e" />
      <path
        d="M170 34L183 49L168 40Z"
        fill="#cdb184"
        stroke="#0f4c6e"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <g className={wingClassName}>
        <path
          d="M120 40C116 26 110 16 100 6L112 9L106 2L119 7L116 0L128 9C134 18 140 28 142 38Z"
          fill="#0f4c6e"
          stroke="#0f4c6e"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M121 41C120 32 117 24 112 17C124 20 134 28 142 39Z"
          fill="#ffffff"
          stroke="#0f4c6e"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </g>
    </>
  );
}
