import { AirmailEdge } from "@/components/AirmailEdge";

export function HeartSeal() {
  return (
    <span data-seal className="relative block size-14 shrink-0">
      <span className="seal-ripple pointer-events-none absolute inset-0 rounded-full border-2 border-ocean opacity-0" />
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        className="seal-stamp absolute inset-0 size-full -rotate-8 overflow-visible text-ocean"
        fill="none"
        stroke="currentColor"
      >
        <circle cx="50" cy="50" r="46" strokeWidth="3" />
        <circle cx="50" cy="50" r="39" strokeWidth="1.5" />
        <path
          d="M50 70 C32 57 28 47 28 40 C28 33 33 29 39 29 C44 29 48 32 50 36 C52 32 56 29 61 29 C67 29 72 33 72 40 C72 47 68 57 50 70 Z"
          fill="currentColor"
          stroke="none"
        />
      </svg>
    </span>
  );
}

export function SealEdge() {
  return (
    <AirmailEdge className="seal-edge absolute inset-x-0 top-0 h-2! rounded-t-[10px] [--edge-gap:var(--sand)]" />
  );
}
