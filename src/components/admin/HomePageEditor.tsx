import { Field, TextArea, TextInput } from "@/components/admin/fields";
import { focusMoved, MoveButtons } from "@/components/admin/MoveButtons";
import type { FieldErrors } from "@/lib/admin-items";
import type { HomeSection } from "@/lib/home-page";
import {
  addTextBlock,
  canAddTextBlock,
  moveSection,
  removeTextBlock,
  replaceSection,
} from "@/lib/home-page-editor";

export type HomePageDraft = { title: string; welcome: string; sections: HomeSection[] };

type HomePageEditorProps = {
  draft: HomePageDraft;
  errors: FieldErrors;
  suggestionsEnabled: boolean;
  onChange: (draft: HomePageDraft) => void;
};

const outlineButton =
  "min-h-12 shrink-0 rounded-xl border-2 border-ocean px-4 text-[18px] font-bold text-ocean disabled:opacity-40";

function newBlockId(): string {
  return `text-${crypto.randomUUID().slice(0, 8)}`;
}

function sectionName(section: HomeSection, textNumber: number): string {
  switch (section.kind) {
    case "heading":
      return "Heading section";
    case "welcome":
      return "Welcome section";
    case "due":
      return "Due section";
    case "list":
      return "Gift list section";
    case "text":
      return `Text block ${textNumber}`;
    case "suggest":
      return "Suggestions section";
  }
}

export function HomePageEditor({
  draft,
  errors,
  suggestionsEnabled,
  onChange,
}: HomePageEditorProps) {
  const isShown = (section: HomeSection) => suggestionsEnabled || section.kind !== "suggest";
  const shown = draft.sections.filter(isShown);
  const setSections = (sections: HomeSection[]) => onChange({ ...draft, sections });
  const update = (next: HomeSection) => setSections(replaceSection(draft.sections, next));
  const errorAt = (section: HomeSection, field: string) =>
    errors[`sections.${draft.sections.indexOf(section)}.${field}`];
  const textNumbers = new Map(
    draft.sections
      .filter((section) => section.kind === "text")
      .map((section, index) => [section.id, index + 1]),
  );

  return (
    <div className="grid gap-4">
      {shown.map((section, index) => {
        const name = sectionName(section, textNumbers.get(section.id) ?? 0);
        const titleId = `section-${section.id}`;
        return (
          <section
            key={section.id}
            aria-labelledby={titleId}
            className="grid gap-4 rounded-[10px] bg-sand p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id={titleId} className="text-[20px] font-bold text-ink">
                {name}
              </h2>
              <MoveButtons
                id={index}
                label={name}
                isFirst={index === 0}
                isLast={index === shown.length - 1}
                onMove={(direction) => {
                  setSections(moveSection(draft.sections, section.id, direction, isShown));
                  focusMoved(direction === "up" ? index - 1 : index + 1, direction);
                }}
              />
            </div>
            {section.kind === "list" ? (
              <p className="text-[16px] text-ink">
                The gift list always shows. Move it to change where it sits.
              </p>
            ) : (
              <label className="flex min-h-12 items-center gap-3 text-[18px] font-semibold text-ink">
                <input
                  type="checkbox"
                  className="size-6 accent-ocean"
                  checked={section.visible}
                  onChange={(event) => update({ ...section, visible: event.target.checked })}
                />
                <span>
                  Show on page<span className="sr-only"> ({name})</span>
                </span>
              </label>
            )}
            {section.kind === "heading" ? (
              <>
                <Field label="Page heading" error={errors["title"]}>
                  {(props) => (
                    <TextInput
                      {...props}
                      value={draft.title}
                      onChange={(event) => onChange({ ...draft, title: event.target.value })}
                    />
                  )}
                </Field>
                <Field label="Subtitle" error={errorAt(section, "subtitle")}>
                  {(props) => (
                    <TextInput
                      {...props}
                      value={section.subtitle}
                      onChange={(event) => update({ ...section, subtitle: event.target.value })}
                    />
                  )}
                </Field>
              </>
            ) : null}
            {section.kind === "welcome" ? (
              <Field label="Welcome message" error={errors["welcome"]}>
                {(props) => (
                  <TextArea
                    {...props}
                    value={draft.welcome}
                    onChange={(event) => onChange({ ...draft, welcome: event.target.value })}
                  />
                )}
              </Field>
            ) : null}
            {section.kind === "due" ? (
              <>
                <Field label="Due label" error={errorAt(section, "label")}>
                  {(props) => (
                    <TextInput
                      {...props}
                      value={section.label}
                      onChange={(event) => update({ ...section, label: event.target.value })}
                    />
                  )}
                </Field>
                <Field
                  label="Due date"
                  error={errorAt(section, "date")}
                  hint="Guests see the date and the weeks to go. Leave it empty to hide this section."
                >
                  {(props) => (
                    <TextInput
                      {...props}
                      type="date"
                      value={section.date ?? ""}
                      onChange={(event) => update({ ...section, date: event.target.value || null })}
                    />
                  )}
                </Field>
                <Field label="Due note" error={errorAt(section, "note")}>
                  {(props) => (
                    <TextArea
                      {...props}
                      value={section.note}
                      onChange={(event) => update({ ...section, note: event.target.value })}
                    />
                  )}
                </Field>
              </>
            ) : null}
            {section.kind === "text" ? (
              <>
                <Field label={`${name} heading`} error={errorAt(section, "heading")}>
                  {(props) => (
                    <TextInput
                      {...props}
                      value={section.heading}
                      onChange={(event) => update({ ...section, heading: event.target.value })}
                    />
                  )}
                </Field>
                <Field label={`${name} body`} error={errorAt(section, "body")}>
                  {(props) => (
                    <TextArea
                      {...props}
                      value={section.body}
                      onChange={(event) => update({ ...section, body: event.target.value })}
                    />
                  )}
                </Field>
                <div>
                  <button
                    type="button"
                    className={outlineButton}
                    onClick={() => setSections(removeTextBlock(draft.sections, section.id))}
                  >
                    Delete {name.toLowerCase()}
                  </button>
                </div>
              </>
            ) : null}
            {section.kind === "suggest" ? (
              <p className="text-[16px] text-ink">
                Guests see a “Know a gift we missed?” box with a button to suggest a gift.
              </p>
            ) : null}
          </section>
        );
      })}
      <div>
        <button
          type="button"
          disabled={!canAddTextBlock(draft.sections)}
          className={outlineButton}
          onClick={() => setSections(addTextBlock(draft.sections, newBlockId()))}
        >
          Add a text block
        </button>
      </div>
    </div>
  );
}
