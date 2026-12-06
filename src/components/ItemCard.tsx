import { useId, useState } from "react";
import { Banknote, Check, CircleDot, ExternalLink, Gift, Heart, Users } from "lucide-react";
import { AirmailEdge } from "@/components/AirmailEdge";
import { Button } from "@/components/ui/button";
import { Postmark } from "@/components/Postmark";
import { PhotoCarousel } from "@/components/PhotoCarousel";
import { useBecameTrue } from "@/lib/use-became-true";
import { useCountChange } from "@/lib/use-count-change";
import { getPictureSources } from "@/lib/photo";
import { getItemState, getPicture, joinNames } from "@/lib/item-state";
import type { GuestListCategory, GuestListItem } from "@/lib/guest-list";

type ItemCardProps = {
  item: GuestListItem;
  category?: GuestListCategory;
  justTaken?: boolean;
  yours?: boolean;
  onReserve?: () => void;
  /** Overrides the guest photo sources. `[]` forces the emoji. */
  sources?: string[];
};

const statusLine = "flex items-start gap-2 text-[16px] leading-snug font-bold text-ink";
const statusIcon = "mt-px size-5 shrink-0";

function YoursPill({ item, animate }: Pick<ItemCardProps, "item"> & { animate: boolean }) {
  return (
    <p
      className={`inline-flex items-center gap-1.5 self-start rounded-full bg-airmail px-4 py-1 text-[16px] font-bold text-white ${
        animate ? "yours-pill" : ""
      }`}
    >
      <Heart
        aria-hidden="true"
        className={`size-4 shrink-0 fill-current ${animate ? "yours-heart" : ""}`}
      />
      {item.kind === "fund" ? "You're giving" : "You're bringing this"}
    </p>
  );
}

function Status({ item }: Pick<ItemCardProps, "item">) {
  const givers = item.kind === "fund" ? item.givers : 0;
  const change = useCountChange(givers);
  const state = getItemState(item);

  if (item.kind === "fund") {
    if (item.givers === 0) {
      return (
        <p className={statusLine}>
          <Users aria-hidden="true" className={statusIcon} />
          <span>Give what feels right.</span>
        </p>
      );
    }
    return (
      <p className={statusLine}>
        <Users aria-hidden="true" className={statusIcon} />
        <span>
          <span key={item.givers} className={`tabular-nums ${change === "up" ? "count-up" : ""}`}>
            {item.givers}
          </span>{" "}
          {item.givers === 1 ? "person is" : "people are"} giving
        </span>
      </p>
    );
  }
  if (state === "taken") {
    return (
      <p className={statusLine}>
        <Check aria-hidden="true" className={statusIcon} />
        <span>Taken by {joinNames(item.takenBy)}</span>
      </p>
    );
  }
  if (state === "partly") {
    return (
      <p className={statusLine}>
        <CircleDot aria-hidden="true" className={statusIcon} />
        <span>
          <span className="tabular-nums">
            {item.qty - item.taken} of {item.qty}
          </span>{" "}
          still needed
        </span>
      </p>
    );
  }
  if (item.qty > 1) {
    return (
      <p className={statusLine}>
        <Gift aria-hidden="true" className={statusIcon} />
        <span>
          <span className="tabular-nums">{item.qty}</span> needed
        </span>
      </p>
    );
  }
  // The button already says it visually; keep the words for screen readers.
  return <p className="sr-only">Still needed</p>;
}

function CashFundPill() {
  return (
    <p className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-ocean px-3 py-1 text-[16px] leading-tight font-bold text-white">
      <Banknote aria-hidden="true" className="size-4 shrink-0" />
      Cash fund
    </p>
  );
}

/** ItemPicture shows the photos in a 4:3 frame, or the category emoji when there are none. */
export function ItemPicture({
  item,
  category,
  sources,
  layout = "thumb",
  still = false,
}: Pick<ItemCardProps, "item" | "category" | "sources"> & {
  layout?: "strip" | "thumb";
  still?: boolean;
}) {
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const shown = (sources ?? getPictureSources(item)).filter((src) => !failed.has(src));
  const fail = (src: string) => setFailed((current) => new Set(current).add(src));
  const [first] = shown;

  if (layout === "strip" && first !== undefined) {
    return <PhotoCarousel title={item.title} sources={still ? [first] : shown} onFail={fail} />;
  }
  const frame =
    layout === "strip"
      ? "w-full rounded-[6px] text-[64px]"
      : "w-24 shrink-0 self-start rounded-lg text-4xl";
  return (
    <div className={`grid aspect-[4/3] place-items-center overflow-hidden bg-sand-pale ${frame}`}>
      {first !== undefined ? (
        <img
          src={first}
          alt=""
          width={1200}
          height={900}
          loading="lazy"
          decoding="async"
          onError={() => fail(first)}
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
  sources,
}: ItemCardProps) {
  const titleId = useId();
  const state = getItemState(item);
  const becameYours = useBecameTrue(yours);
  const taken = state === "taken";
  const buttonLabel = yours
    ? item.kind === "fund"
      ? "You're giving cash"
      : "Reserved for you"
    : item.kind === "fund"
      ? "Give cash"
      : "I'll bring this";

  return (
    <article
      className={`relative flex h-full flex-col rounded-[10px] p-3 shadow-[0_1px_2px_rgb(15_76_110/0.25)] ${
        yours ? "pt-5" : ""
      } ${taken ? "bg-stone" : "bg-sand"}`}
    >
      {yours ? (
        <AirmailEdge
          className={`absolute inset-x-0 top-0 h-2! rounded-t-[10px] ${becameYours ? "yours-edge" : ""} ${
            taken ? "[--edge-gap:var(--stone)]" : "[--edge-gap:var(--sand)]"
          }`}
        />
      ) : null}
      <div className={`flex flex-1 flex-col ${taken ? "grayscale" : ""}`}>
        {item.kind === "fund" ? (
          <div className="relative rounded-lg border-2 border-dashed border-ocean bg-white p-1">
            <ItemPicture
              item={item}
              category={category}
              sources={sources}
              layout="strip"
              still={taken}
            />
            <CashFundPill />
          </div>
        ) : (
          <ItemPicture
            item={item}
            category={category}
            sources={sources}
            layout="strip"
            still={taken}
          />
        )}
        <div className="flex flex-1 flex-col px-1 pt-3.5">
          <h2
            id={titleId}
            className="line-clamp-2 text-[22px] leading-tight font-extrabold break-words text-ink"
          >
            {item.title}
          </h2>
          {item.note ? (
            <p className="mt-1.5 line-clamp-3 text-[16px] break-words text-ocean-muted">
              {item.note}
            </p>
          ) : null}
          {item.link ? (
            <p className="mt-1.5">
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="-my-3 inline-flex items-center gap-1.5 py-3 text-[16px] font-semibold text-ocean underline"
              >
                See an example
                <ExternalLink aria-hidden="true" className="size-4" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </p>
          ) : null}
          <div className="mt-auto flex flex-col gap-3 pt-4">
            {yours ? <YoursPill item={item} animate={becameYours} /> : null}
            <Status item={item} />
            {taken && !yours ? null : (
              <Button
                type="button"
                disabled={yours}
                onClick={onReserve}
                aria-describedby={titleId}
                className="h-12 w-full rounded-xl bg-ocean text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed disabled:bg-stone-deep disabled:text-ocean-muted disabled:opacity-100"
              >
                {buttonLabel}
              </Button>
            )}
          </div>
        </div>
      </div>
      {item.kind === "gift" && taken ? (
        <Postmark names={item.takenBy} date={item.takenOn} animate={justTaken} />
      ) : null}
    </article>
  );
}
