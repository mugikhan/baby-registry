import { useState } from "react";
import { Field, TextArea, TextInput } from "@/components/admin/fields";
import { focusMoved, MoveButtons } from "@/components/admin/MoveButtons";
import type { FieldErrors } from "@/lib/admin-items";
import { removeStampPhoto, uploadStampPhoto } from "@/lib/admin-api";
import { DEFAULT_STAMP_EMOJI, type HeadingSection, type HomeSection } from "@/lib/home-page";
import { resizePhoto } from "@/lib/resize-photo";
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

const QUICK_EMOJI = ["🍼", "🧸", "🐣", "🌙", "☁️", "💙"] as const;

function StampField({
  section,
  error,
  onStamp,
}: {
  section: HeadingSection;
  error: string | undefined;
  onStamp: (stamp: HeadingSection["stamp"]) => void;
}) {
  const [choice, setChoice] = useState(section.stamp.kind);
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  const { stamp } = section;
  const name = `stamp-${section.id}`;

  async function run(task: () => Promise<{ ok: true; stamp: HeadingSection["stamp"] } | string>) {
    setPhotoError(undefined);
    setBusy(true);
    try {
      const result = await task();
      if (typeof result === "string") return setPhotoError(result);
      onStamp(result.stamp);
    } catch {
      setPhotoError("The photo was not saved. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function stampOf(settings: { homePage: { sections: HomeSection[] } }) {
    for (const entry of settings.homePage.sections) {
      if (entry.kind === "heading") return entry.stamp;
    }
    return stamp;
  }

  function pickPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void run(async () => {
      const resized = await resizePhoto(file).catch(() => undefined);
      if (!resized) return "That file is not a photo. Pick an image from your camera roll.";
      const result = await uploadStampPhoto(resized);
      if (!result.ok) {
        return result.errors["photo"] ?? result.errors["form"] ?? "The photo was not saved";
      }
      return { ok: true, stamp: stampOf(result.settings) };
    });
  }

  function removePhoto() {
    void run(async () => {
      const result = await removeStampPhoto();
      if (!result.ok) return result.errors["form"] ?? "The photo was not removed";
      return { ok: true, stamp: stampOf(result.settings) };
    });
  }

  const radio = "flex min-h-12 items-center gap-3 text-[18px] font-semibold text-ink";
  const message = error ?? photoError;
  return (
    <fieldset className="grid gap-3">
      <legend className="text-[18px] font-bold text-ink">Stamp</legend>
      <div className="flex flex-wrap gap-x-6">
        <label className={radio}>
          <input
            type="radio"
            name={name}
            className="size-6 accent-ocean"
            checked={choice === "emoji"}
            onChange={() => {
              setChoice("emoji");
              if (stamp.kind === "photo") onStamp({ kind: "emoji", emoji: DEFAULT_STAMP_EMOJI });
            }}
          />
          <span>Emoji</span>
        </label>
        <label className={radio}>
          <input
            type="radio"
            name={name}
            className="size-6 accent-ocean"
            checked={choice === "photo"}
            onChange={() => setChoice("photo")}
          />
          <span>Photo</span>
        </label>
      </div>
      {choice === "emoji" ? (
        <>
          <Field label="Stamp emoji">
            {(props) => (
              <TextInput
                {...props}
                maxLength={16}
                value={stamp.kind === "emoji" ? stamp.emoji : ""}
                onChange={(event) => onStamp({ kind: "emoji", emoji: event.target.value })}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            {QUICK_EMOJI.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`Use ${emoji}`}
                aria-pressed={stamp.kind === "emoji" && stamp.emoji === emoji}
                onClick={() => onStamp({ kind: "emoji", emoji })}
                className="size-12 rounded-xl border-2 border-ocean text-[24px] aria-pressed:bg-ocean/15"
              >
                {emoji}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="grid gap-3">
          {stamp.kind === "photo" ? (
            <img
              src={`/api/admin/img/${stamp.key}`}
              alt="Stamp photo"
              className="size-24 rounded-xl object-cover"
            />
          ) : null}
          <label className="grid gap-1 text-[18px] font-bold text-ink">
            {busy ? "Saving photo…" : "Stamp photo file"}
            <input
              type="file"
              accept="image/*"
              disabled={busy}
              onChange={pickPhoto}
              className="min-h-12 text-[16px] font-normal"
            />
          </label>
          {stamp.kind === "photo" && !busy ? (
            <div>
              <button type="button" className={outlineButton} onClick={removePhoto}>
                Remove photo
              </button>
            </div>
          ) : null}
        </div>
      )}
      {message ? (
        <p role="alert" className="text-[16px] font-semibold text-airmail-deep">
          {message}
        </p>
      ) : null}
    </fieldset>
  );
}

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
                <Field label="Small top line" error={errorAt(section, "eyebrow")}>
                  {(props) => (
                    <TextInput
                      {...props}
                      value={section.eyebrow}
                      onChange={(event) => update({ ...section, eyebrow: event.target.value })}
                    />
                  )}
                </Field>
                <Field label="Page heading" error={errors["title"]}>
                  {(props) => (
                    <TextInput
                      {...props}
                      value={draft.title}
                      onChange={(event) => onChange({ ...draft, title: event.target.value })}
                    />
                  )}
                </Field>
                <Field label="Description" error={errorAt(section, "subtitle")}>
                  {(props) => (
                    <TextInput
                      {...props}
                      value={section.subtitle}
                      onChange={(event) => update({ ...section, subtitle: event.target.value })}
                    />
                  )}
                </Field>
                <Field
                  label="Shower date"
                  error={errorAt(section, "date")}
                  hint="Guests see the date on the envelope and the days to go. Leave it empty to hide it."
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
                <StampField
                  section={section}
                  error={errorAt(section, "stamp")}
                  onStamp={(stamp) => update({ ...section, stamp })}
                />
                <div>
                  <label className="flex min-h-12 items-center gap-3 text-[18px] font-semibold text-ink">
                    <input
                      type="checkbox"
                      className="size-6 accent-ocean"
                      checked={section.motion}
                      onChange={(event) => update({ ...section, motion: event.target.checked })}
                    />
                    <span>Play the opening animation</span>
                  </label>
                  <p className="mt-1 text-[16px] text-ocean-muted">
                    Guests see the envelope open once on each phone. Phones set to reduce motion
                    never see it.
                  </p>
                </div>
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
