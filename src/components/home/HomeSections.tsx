import { useState, type ReactNode } from "react";
import { Fillable } from "@/components/home/Placeholder";
import {
  formatDueDate,
  weeksToGo,
  type DueSection,
  type HomeSection,
  type TextSection,
} from "@/lib/home-page";

type HomeSectionsProps = {
  sections: readonly HomeSection[];
  title: string;
  welcome: string;
  suggestionsEnabled: boolean;
  preview?: boolean;
  list: ReactNode;
  suggest: ReactNode;
};

const CARD = "rounded-[10px] bg-sand p-5";

function HeadingBlock({
  title,
  subtitle,
  preview,
}: {
  title: string;
  subtitle: string;
  preview: boolean;
}) {
  const Title = preview ? "div" : "h1";
  return (
    <div className="min-w-0 pt-2 pb-4">
      <Title className="text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-balance text-ocean">
        <Fillable value={title} placeholder="Page heading" preview={preview} />
      </Title>
      <p className="mt-2 text-[16px] text-ocean-muted">
        <Fillable value={subtitle} placeholder="Subtitle" preview={preview} />
      </p>
    </div>
  );
}

function DueBlock({ section, preview }: { section: DueSection; preview: boolean }) {
  const [now] = useState(() => new Date());
  if (!section.date && !preview) return null;
  return (
    <section aria-label={section.label || "Due date"} className={CARD}>
      <h2 className="text-[20px] font-bold text-ink">
        <Fillable value={section.label} placeholder="Label" preview={preview} />
      </h2>
      <p className="mt-1 text-[24px] font-extrabold text-ocean">
        <Fillable value={section.date} placeholder="Due date" preview={preview}>
          {(value) => formatDueDate(value)}
        </Fillable>
      </p>
      {section.date ? (
        <p className="mt-1 text-[18px] font-semibold text-ink">{weeksToGo(section.date, now)}</p>
      ) : null}
      {section.note ? (
        <p className="mt-2 text-[16px] break-words whitespace-pre-line text-ink">{section.note}</p>
      ) : null}
    </section>
  );
}

function TextBlock({ section, preview }: { section: TextSection; preview: boolean }) {
  if (!preview && !section.heading && !section.body) return null;
  return (
    <section className={CARD}>
      <h2 className="text-[20px] font-bold text-ink">
        <Fillable value={section.heading} placeholder="Text block heading" preview={preview} />
      </h2>
      <p className="mt-1 text-[18px] break-words whitespace-pre-line text-ink">
        <Fillable value={section.body} placeholder="Text block body" preview={preview} />
      </p>
    </section>
  );
}

/** HomeSections renders the front page layout for the guest page and the admin preview. */
export function HomeSections({
  sections,
  title,
  welcome,
  suggestionsEnabled,
  preview = false,
  list,
  suggest,
}: HomeSectionsProps) {
  return (
    <div className="flex flex-col gap-5">
      {sections.map((section) => {
        if (section.kind === "list") return <div key={section.id}>{list}</div>;
        if (!section.visible) return null;
        switch (section.kind) {
          case "heading":
            return (
              <HeadingBlock
                key={section.id}
                title={title}
                subtitle={section.subtitle}
                preview={preview}
              />
            );
          case "welcome":
            if (!welcome && !preview) return null;
            return (
              <p key={section.id} className="text-[18px] break-words whitespace-pre-line text-ink">
                <Fillable value={welcome} placeholder="Welcome message" preview={preview} />
              </p>
            );
          case "due":
            return <DueBlock key={section.id} section={section} preview={preview} />;
          case "text":
            return <TextBlock key={section.id} section={section} preview={preview} />;
          case "suggest":
            return suggestionsEnabled ? <div key={section.id}>{suggest}</div> : null;
          default: {
            const _exhaustive: never = section;
            return _exhaustive;
          }
        }
      })}
    </div>
  );
}
