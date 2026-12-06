import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { chipClass } from "@/components/chip";
import { ItemCard } from "@/components/ItemCard";
import { Field, SelectInput, TextArea, TextInput } from "@/components/admin/fields";
import {
  ItemInputSchema,
  ItemUpdateSchema,
  toFieldErrors,
  type AdminCategory,
  type AdminItem,
  type FieldErrors,
  type ItemInput,
  type ItemUpdate,
} from "@/lib/admin-items";
import { getPictureSources, splitLinkLines } from "@/lib/photo";
import { removeAdminPhoto, uploadAdminPhoto } from "@/lib/admin-api";
import type { GuestListItem } from "@/lib/guest-list";
import { parseQty, QTY_MAX, QTY_MIN, QTY_PICKS, stepQty } from "@/lib/qty";
import { resizePhoto } from "@/lib/resize-photo";

interface FormValues {
  title: string;
  categoryId: string;
  note: string;
  link: string;
  emoji: string;
  imageUrls: string;
  qty: string;
}

type ItemType = AdminItem["type"];

type ItemFormProps = { categories: AdminCategory[]; onCancel: () => void } & (
  | {
      mode: "create";
      type: ItemType;
      onSave: (input: ItemInput) => Promise<FieldErrors | undefined>;
    }
  | {
      mode: "edit";
      item: AdminItem;
      onSave: (input: ItemUpdate) => Promise<FieldErrors | undefined>;
    }
);

const EMPTY: FormValues = {
  title: "",
  categoryId: "",
  note: "",
  link: "",
  emoji: "",
  imageUrls: "",
  qty: "1",
};

function fromItem(item: AdminItem): FormValues {
  return {
    title: item.title,
    categoryId: String(item.categoryId),
    note: item.note,
    link: item.link ?? "",
    emoji: item.emoji ?? "",
    imageUrls: item.imageUrls.join("\n"),
    qty: String(item.qty),
  };
}

const parseNumber = (raw: string) => (raw.trim() === "" ? undefined : Number(raw));

function toCreateCandidate(type: ItemType, values: FormValues) {
  const link = values.link.trim();
  const emoji = values.emoji.trim();
  const common = {
    title: values.title,
    categoryId: parseNumber(values.categoryId),
    note: values.note,
    imageUrls: splitLinkLines(values.imageUrls),
    ...(emoji ? { emoji } : {}),
  };
  return type === "gift"
    ? { type, ...common, ...(link ? { link } : {}), qty: parseNumber(values.qty) }
    : { type, ...common };
}

function toUpdateCandidate(type: ItemType, values: FormValues) {
  return {
    title: values.title,
    categoryId: parseNumber(values.categoryId),
    note: values.note,
    emoji: values.emoji.trim() || null,
    imageUrls: splitLinkLines(values.imageUrls),
    ...(type === "gift" ? { link: values.link.trim() || null, qty: parseNumber(values.qty) } : {}),
  };
}

function toPreview(
  type: ItemType,
  values: FormValues,
  taken: number,
  imageKey: string | null,
): GuestListItem {
  const base = {
    id: 0,
    title: values.title.trim() || (type === "gift" ? "Your gift title" : "Your fund title"),
    note: values.note,
    categoryId: Number(values.categoryId) || 0,
    emoji: values.emoji.trim() || null,
    imageKey,
    imageUrls: splitLinkLines(values.imageUrls),
  };
  if (type === "fund") return { ...base, kind: "fund", link: null, givers: 0 };
  const link = values.link.trim();
  const qty = Number(values.qty);
  return {
    ...base,
    kind: "gift",
    link: link.startsWith("https://") ? link : null,
    qty: Number.isInteger(qty) && qty >= 1 ? qty : 1,
    taken,
    takenBy: [],
    takenOn: null,
  };
}

export function ItemForm(props: ItemFormProps) {
  const { categories, onCancel } = props;
  const type = props.mode === "create" ? props.type : props.item.type;
  const taken = props.mode === "edit" ? props.item.claimCount : 0;
  const [values, setValues] = useState(props.mode === "edit" ? fromItem(props.item) : EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [imageKey, setImageKey] = useState(props.mode === "edit" ? props.item.imageKey : null);
  const [localPhoto, setLocalPhoto] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const localPhotoRef = useRef<string | null>(null);

  useEffect(() => () => clearLocalPhoto(), []);

  function clearLocalPhoto() {
    if (localPhotoRef.current) URL.revokeObjectURL(localPhotoRef.current);
    localPhotoRef.current = null;
    setLocalPhoto(null);
  }

  async function pickPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || props.mode !== "edit") return;
    setPhotoError(undefined);
    setPhotoBusy(true);
    try {
      const resized = await resizePhoto(file).catch(() => undefined);
      if (!resized)
        return setPhotoError("That file is not a photo. Pick an image from your camera roll.");
      clearLocalPhoto();
      localPhotoRef.current = URL.createObjectURL(resized);
      setLocalPhoto(localPhotoRef.current);
      const result = await uploadAdminPhoto(props.item.id, resized);
      if (!result.ok) {
        clearLocalPhoto();
        return setPhotoError(
          result.errors["photo"] ?? result.errors["form"] ?? "The photo was not saved",
        );
      }
      setImageKey(result.item.imageKey);
      clearLocalPhoto();
    } catch {
      clearLocalPhoto();
      setPhotoError("The photo was not saved. Check your connection and try again.");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    if (props.mode !== "edit") return;
    setPhotoError(undefined);
    setPhotoBusy(true);
    try {
      const result = await removeAdminPhoto(props.item.id);
      if (!result.ok) return setPhotoError(result.errors["form"] ?? "The photo was not removed");
      setImageKey(null);
    } catch {
      setPhotoError("The photo was not removed. Check your connection and try again.");
    } finally {
      setPhotoBusy(false);
    }
  }

  const set = (field: keyof FormValues) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [field]: event.target.value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    let serverErrors: FieldErrors | undefined;
    if (props.mode === "create") {
      const parsed = ItemInputSchema.safeParse(toCreateCandidate(type, values));
      if (!parsed.success) return setErrors(toFieldErrors(parsed.error));
      setSaving(true);
      serverErrors = await props.onSave(parsed.data);
    } else {
      const parsed = ItemUpdateSchema.safeParse(toUpdateCandidate(type, values));
      if (!parsed.success) return setErrors(toFieldErrors(parsed.error));
      setSaving(true);
      serverErrors = await props.onSave(parsed.data);
    }
    setSaving(false);
    setErrors(serverErrors ?? {});
  }

  const preview = toPreview(type, values, taken, imageKey);
  const uploadSrc = localPhoto ?? (imageKey ? `/api/admin/img/${imageKey}` : null);
  const previewSources = [
    ...(uploadSrc ? [uploadSrc] : []),
    ...getPictureSources({ imageKey: null, imageUrls: preview.imageUrls }, { admin: true }),
  ];
  const hasPhoto = uploadSrc !== null;
  const photoButton =
    "min-h-12 rounded-xl border-2 border-ocean px-5 text-[18px] font-bold text-ocean disabled:opacity-60";
  const qtyHint =
    "Each guest brings one. Use more than 1 for things you need several of, like nappies or clothes." +
    (taken > 0
      ? ` ${taken} ${taken === 1 ? "guest has" : "guests have"} already reserved this.`
      : "");
  const qtyNow = parseQty(values.qty);
  const setQty = (qty: number) => setValues((current) => ({ ...current, qty: String(qty) }));
  const stepButton =
    "grid size-12 shrink-0 place-items-center rounded-xl border-2 border-ocean text-ocean hover:bg-ground-deep active:bg-ocean-pressed active:text-white disabled:border-stone-deep disabled:text-ocean-muted disabled:hover:bg-transparent";

  return (
    <div className="grid items-start gap-8 min-[900px]:grid-cols-2">
      <form onSubmit={submit} noValidate className="grid gap-5">
        {errors["form"] ? (
          <p role="alert" className="font-semibold text-airmail-deep">
            {errors["form"]}
          </p>
        ) : null}
        <Field label="Title" error={errors["title"]}>
          {(props) => (
            <TextInput {...props} value={values.title} onChange={set("title")} autoComplete="off" />
          )}
        </Field>
        <Field label="Category" error={errors["categoryId"]}>
          {(props) => (
            <SelectInput {...props} value={values.categoryId} onChange={set("categoryId")}>
              <option value="">Choose a category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.emoji} {category.name}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
        <Field label="Note" error={errors["note"]} hint="Up to 280 characters.">
          {(props) => <TextArea {...props} value={values.note} onChange={set("note")} />}
        </Field>
        {type === "gift" ? (
          <Field
            label="Example link"
            error={errors["link"]}
            hint="Optional. Must start with https://"
          >
            {(props) => (
              <TextInput
                {...props}
                type="url"
                inputMode="url"
                value={values.link}
                onChange={set("link")}
              />
            )}
          </Field>
        ) : null}
        <Field
          label="Emoji"
          error={errors["emoji"]}
          hint="Optional. The category emoji shows if empty."
        >
          {(props) => <TextInput {...props} value={values.emoji} onChange={set("emoji")} />}
        </Field>
        {type === "gift" ? (
          <div className="grid gap-3">
            <Field label="How many guests can bring this?" error={errors["qty"]} hint={qtyHint}>
              {(props) => (
                <div className="mt-1 flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Fewer"
                    disabled={qtyNow !== undefined && qtyNow <= QTY_MIN}
                    onClick={() => setQty(stepQty(values.qty, -1))}
                    className={stepButton}
                  >
                    <Minus aria-hidden="true" className="size-6" />
                  </button>
                  <input
                    {...props}
                    inputMode="numeric"
                    autoComplete="off"
                    value={values.qty}
                    onChange={set("qty")}
                    className="block min-h-12 w-20 rounded-xl border-2 border-ocean bg-sand-pale px-3 text-center text-[18px] text-ink tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ocean/40 aria-[invalid=true]:border-airmail"
                  />
                  <button
                    type="button"
                    aria-label="More"
                    disabled={qtyNow !== undefined && qtyNow >= QTY_MAX}
                    onClick={() => setQty(stepQty(values.qty, 1))}
                    className={stepButton}
                  >
                    <Plus aria-hidden="true" className="size-6" />
                  </button>
                </div>
              )}
            </Field>
            <div
              role="group"
              aria-label="Quick picks"
              className="grid grid-cols-3 gap-2 min-[420px]:grid-cols-6"
            >
              {QTY_PICKS.map((pick) => (
                <button
                  key={pick}
                  type="button"
                  data-state={qtyNow === pick ? "on" : "off"}
                  aria-pressed={qtyNow === pick}
                  onClick={() => setQty(pick)}
                  className={`${chipClass} justify-center tabular-nums`}
                >
                  {pick}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <Field
          label="Photo links"
          error={errors["imageUrls"]}
          hint="Optional. One link per line, up to 5. Each must start with https://"
        >
          {(props) => (
            <TextArea {...props} value={values.imageUrls} onChange={set("imageUrls")} rows={5} />
          )}
        </Field>
        <div className="grid gap-2">
          <p className="text-[18px] font-bold text-ink">Photo</p>
          {props.mode === "edit" ? (
            <>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => fileInput.current?.click()}
                  className={photoButton}
                >
                  {photoBusy ? "Saving photo…" : hasPhoto ? "Replace photo" : "Add a photo"}
                </button>
                {hasPhoto && !photoBusy ? (
                  <button type="button" onClick={removePhoto} className={photoButton}>
                    Remove photo
                  </button>
                ) : null}
              </div>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                onChange={pickPhoto}
                className="hidden"
                aria-label="Photo file"
              />
              {photoError ? (
                <p role="alert" className="font-semibold text-airmail-deep">
                  {photoError}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-[16px] text-ocean-muted">
              You can add a photo after the first save.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={saving}
            className="min-h-12 flex-1 rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed disabled:opacity-60"
          >
            {saving ? "Saving…" : props.mode === "create" ? "Save as draft" : "Save changes"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-12 rounded-xl border-2 border-ocean px-5 text-[18px] font-bold text-ocean"
          >
            Cancel
          </button>
        </div>
      </form>
      <section aria-label="Card preview" className="min-[900px]:sticky min-[900px]:top-5">
        <h2 className="mb-3 text-[20px] font-bold text-ink">Preview</h2>
        <ItemCard
          item={preview}
          category={categories.find((c) => c.id === preview.categoryId)}
          sources={previewSources}
        />
      </section>
    </div>
  );
}
