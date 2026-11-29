import { useState } from "react";
import { Check, CircleDot, Circle, ExternalLink, Heart, Users } from "lucide-react";
import { AirmailEdge } from "@/components/AirmailEdge";
import { Button } from "@/components/ui/button";
import { Postmark } from "@/components/Postmark";
import { getItemState, getPicture, joinNames } from "@/lib/item-state";
import type { GuestListCategory, GuestListItem } from "@/lib/guest-list";

type ItemCardProps = {
  item: GuestListItem;
  category?: GuestListCategory;
  justTaken?: boolean;
  yours?: boolean;
  onReserve?: () => void;
  /** Overrides the guest path `/img/<imageKey>`. `null` forces the emoji. */
  imageSrc?: string | null;
};

function Status({ item }: ItemCardProps) {
  const state = getItemState(item);
  const base = "mt-2 flex items-center gap-2 text-[16px] font-semibold text-ocean-muted";
  const icon = "size-5 shrink-0";

  if (item.kind === "fund") {
    return (
      <p className={base}>
        <Users aria-hidden="true" className={icon} />
        <span>
          <span className="tabular-nums">{item.givers}</span>{" "}
          {item.givers === 1 ? "person is" : "people are"} giving
        </span>
      </p>
    );
  }
  if (state === "taken") {
    return (
      <p className={base}>
        <Check aria-hidden="true" className={icon} />
        Taken by {joinNames(item.takenBy)}
      </p>
    );
  }
  if (state === "partly") {
    return (
      <p className={base}>
        <CircleDot aria-hidden="true" className={icon} />
        <span>
          <span className="tabular-nums">
            {item.qty - item.taken} of {item.qty}
          </span>{" "}
          still needed
        </span>
      </p>
    );
  }
  return (
    <p className={base}>
      <Circle aria-hidden="true" className={icon} />
      Still needed
    </p>
  );
}

function Picture({ item, category, imageSrc }: ItemCardProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = imageSrc !== undefined ? imageSrc : item.imageKey ? `/img/${item.imageKey}` : null;
  return (
    <div className="grid size-[72px] shrink-0 place-items-center overflow-hidden rounded-lg bg-sand-pale text-4xl">
      {src && src !== failedSrc ? (
        <img
          src={src}
          alt={item.title}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
          className="size-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{getPicture(item, category)}</span>
      )}
    </div>
  );
}

export function ItemCard({
  item,
  category,
  justTaken = false,
  yours = false,
  onReserve,
  imageSrc,
}: ItemCardProps) {
  const state = getItemState(item);
  const taken = state === "taken";
  const mine = yours;
  const buttonLabel = mine
    ? item.kind === "fund"
      ? "You're giving cash"
      : "Reserved for you"
    : {
        needed: "I'll bring this",
        partly: "I'll bring this",
        taken: "Taken",
        fund: "Give cash",
      }[state];

  return (
    <article
      className={`relative flex flex-col rounded-[10px] p-4 shadow-[0_1px_2px_rgb(15_76_110/0.25)] ${
        mine ? "pt-6" : ""
      } ${taken ? "bg-stone" : "bg-sand"}`}
    >
      {mine ? (
        <AirmailEdge
          className={`absolute inset-x-0 top-0 h-2! rounded-t-[10px] ${
            taken ? "[--edge-gap:var(--stone)]" : "[--edge-gap:var(--sand)]"
          }`}
        />
      ) : null}
      <div className={`flex flex-1 flex-col gap-3.5 ${taken ? "grayscale" : ""}`}>
        <div className="flex gap-3.5">
          <Picture item={item} category={category} imageSrc={imageSrc} />
          <div className="min-w-0">
            <h2 className="text-[20px] leading-tight font-bold text-ink">{item.title}</h2>
            {mine ? (
              <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-airmail px-4 py-1 text-[16px] font-bold text-white">
                <Heart aria-hidden="true" className="size-4 shrink-0 fill-current" />
                {item.kind === "fund" ? "You're giving" : "You're bringing this"}
              </p>
            ) : null}
            <div className={taken ? "min-h-[88px] pr-[96px]" : ""}>
              <p className="mt-1 text-[16px] text-ocean-muted">{item.note}</p>
              {item.link ? (
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex min-h-12 items-center gap-1.5 text-[16px] font-semibold text-ocean underline"
                >
                  See an example
                  <ExternalLink aria-hidden="true" className="size-4" />
                </a>
              ) : null}
              {taken ? null : <Status item={item} category={category} />}
            </div>
            {taken ? <Status item={item} category={category} /> : null}
          </div>
        </div>
        <Button
          type="button"
          disabled={taken || mine}
          onClick={onReserve}
          className="mt-auto h-12 w-full rounded-xl bg-ocean text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed disabled:bg-stone-deep disabled:text-ocean-muted disabled:opacity-100"
        >
          {buttonLabel}
        </Button>
      </div>
      {item.kind === "gift" && taken ? (
        <Postmark names={item.takenBy} date={item.takenOn} animate={justTaken} />
      ) : null}
    </article>
  );
}
