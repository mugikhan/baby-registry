import { Link } from "@tanstack/react-router";
import { Gift } from "lucide-react";
import { useCountChange } from "@/lib/use-count-change";

export function YourGiftsPill({ yoursCount }: { yoursCount: number }) {
  const change = useCountChange(yoursCount);
  return (
    <span
      key={change === "up" ? yoursCount : undefined}
      className={`inline-flex shrink-0 ${change === "up" ? "pill-bump" : ""}`}
    >
      <Link
        to="/your-gifts"
        className={`inline-flex min-h-12 items-center gap-2 rounded-full bg-airmail px-4 text-[16px] font-bold whitespace-nowrap text-white hover:bg-airmail/90`}
      >
        <Gift aria-hidden="true" className="size-5" />
        <span>
          Your gifts ·{" "}
          <span
            key={yoursCount}
            className={`tabular-nums ${change === "up" ? "count-up" : change === "down" ? "count-down" : ""}`}
          >
            {yoursCount}
          </span>
        </span>
      </Link>
    </span>
  );
}

type RegistryHeaderProps = {
  title: string;
  subtitle: string;
  yoursCount: number;
};

export function RegistryHeader({ title, subtitle, yoursCount }: RegistryHeaderProps) {
  return (
    <header className="flex items-start justify-between gap-4 pt-6 pb-4">
      <div className="min-w-0">
        <h1 className="text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-balance text-ocean">
          {title}
        </h1>
        {subtitle ? <p className="mt-2 text-[16px] text-ocean-muted">{subtitle}</p> : null}
      </div>
      <YourGiftsPill yoursCount={yoursCount} />
    </header>
  );
}
