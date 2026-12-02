import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { PinField } from "@/components/PinField";
import { sheetClass, useKeyboardInset } from "@/lib/use-keyboard-inset";
import { Field, TextArea, TextInput } from "@/components/admin/fields";
import {
  anonymiseAdminGuests,
  changeFamilyPin,
  fetchAdminSettings,
  saveAdminSettings,
} from "@/lib/admin-api";
import { DELETE_AFTER_LABEL, DELETE_AFTER_MS, type AnonymiseCounts } from "@/lib/guest-deletion";
import type { FieldErrors } from "@/lib/admin-items";
import type { AdminSettings } from "@/lib/admin-settings";

export const Route = createFileRoute("/admin/settings")({
  ssr: false,
  loader: () => fetchAdminSettings(),
  head: () => ({ meta: [{ title: "Settings · Baby Khan" }] }),
  component: AdminSettingsPage,
});

const solidButton =
  "min-h-12 shrink-0 rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed disabled:opacity-60";

function TextForm({ initial }: { initial: AdminSettings }) {
  const [cashNote, setCashNote] = useState(initial.cashNote);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    try {
      const result = await saveAdminSettings({ cashNote });
      if (result.ok) {
        setCashNote(result.settings.cashNote);
        setErrors({});
        setSaved(true);
      } else {
        setErrors(result.errors);
      }
    } catch {
      setErrors({ form: "The settings were not saved. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-6 grid max-w-[40rem] gap-4">
      <Field label="How to give cash" error={errors["cashNote"]}>
        {(props) => (
          <TextArea
            {...props}
            value={cashNote}
            onChange={(event) => setCashNote(event.target.value)}
          />
        )}
      </Field>
      {errors["form"] ? (
        <p role="alert" className="font-semibold text-airmail-deep">
          {errors["form"]}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className={solidButton}>
          Save
        </button>
        {saved ? (
          <p role="status" className="text-[16px] font-semibold text-ink">
            Saved
          </p>
        ) : null}
      </div>
    </form>
  );
}

function PinDialog({
  pin,
  open,
  saving,
  onConfirm,
  onKeep,
}: {
  pin: string;
  open: boolean;
  saving: boolean;
  onConfirm: () => void;
  onKeep: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  useKeyboardInset(ref, open);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      keepRef.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function clickBackdrop(event: React.MouseEvent<HTMLDialogElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    if (!inside && !saving) onKeep();
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="pin-dialog-title"
      onClose={onKeep}
      onCancel={(event) => {
        if (saving) event.preventDefault();
      }}
      onClick={clickBackdrop}
      className={sheetClass}
    >
      {open ? (
        <div className="flex flex-col gap-4">
          <h2 id="pin-dialog-title" className="text-[20px] leading-tight font-bold text-ink">
            Change the PIN to
            <span className="mt-1 block text-[40px] leading-none font-extrabold tracking-[0.2em] text-ink tabular-nums">
              {pin}
            </span>
          </h2>
          <p className="text-[18px] text-ink">
            Every guest is signed out and must enter the new PIN within a minute. Their reserved
            gifts stay. Send the new invite after.
          </p>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={onConfirm}
              className="min-h-12 w-full rounded-xl bg-airmail-deep px-5 text-[18px] font-bold text-white disabled:opacity-60"
            >
              {saving ? "Changing…" : "Change PIN"}
            </button>
            <button
              type="button"
              ref={keepRef}
              disabled={saving}
              onClick={onKeep}
              className="min-h-12 w-full rounded-xl border-2 border-ocean bg-transparent px-5 text-[18px] font-bold text-ocean hover:bg-sand-deep disabled:opacity-60"
            >
              Keep the current PIN
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

function PinForm() {
  const [pin, setPin] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [expanded, setExpanded] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  function ask(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    if (!/^\d{4}$/.test(pin)) {
      setErrors({ pin: "Use exactly 4 digits" });
      return;
    }
    setErrors({});
    setAsking(true);
  }

  async function change() {
    setBusy(true);
    try {
      const result = await changeFamilyPin({ pin });
      setAsking(false);
      if (result.ok) {
        setPin("");
        setErrors({});
        setExpanded(false);
        setSaved(true);
      } else {
        setErrors(result.errors);
        setExpanded(true);
      }
    } catch {
      setAsking(false);
      setErrors({ form: "The PIN was not changed. Try again." });
      setExpanded(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-10 grid max-w-[40rem] gap-4">
      <details
        open={expanded}
        onToggle={(event) => setExpanded(event.currentTarget.open)}
        className="group"
      >
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl focus-visible:ring-3 focus-visible:ring-ocean/40 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block text-[24px] leading-tight font-bold text-ink">
              Change family PIN
            </span>
            <span className="block text-[18px] text-ink">Signs every guest out.</span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-7 shrink-0 text-ocean motion-safe:transition-transform group-open:rotate-180"
          />
        </summary>
        <form onSubmit={ask} noValidate className="mt-4 grid gap-4">
          <p className="text-[18px] text-ink">
            Every guest must enter the new PIN within a minute. Guests keep their reserved gifts.
          </p>
          <Field label="New PIN" error={errors["pin"]}>
            {(props) => (
              <div className="max-w-[19rem]">
                <PinField {...props} autoComplete="off" value={pin} onChange={setPin} />
              </div>
            )}
          </Field>
          {errors["form"] ? (
            <p role="alert" className="font-semibold text-airmail-deep">
              {errors["form"]}
            </p>
          ) : null}
          <div>
            <button type="submit" className={solidButton}>
              Change PIN…
            </button>
          </div>
        </form>
      </details>
      {saved ? (
        <p role="status" className="text-[16px] font-semibold text-ink">
          PIN changed. The invite message now shows the new PIN.
        </p>
      ) : null}
      <PinDialog
        pin={pin}
        open={asking}
        saving={busy}
        onConfirm={() => void change()}
        onKeep={() => setAsking(false)}
      />
    </section>
  );
}

function DeleteGuestsForm() {
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<string>();
  const [counts, setCounts] = useState<AnonymiseCounts>();
  const [busy, setBusy] = useState(false);
  const [available] = useState(() => Date.now() >= DELETE_AFTER_MS);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(undefined);
    try {
      const result = await anonymiseAdminGuests();
      if (result.ok) {
        setCounts(result.counts);
        setConfirm("");
      } else {
        setMessage(result.message);
      }
    } catch {
      setMessage("The details were not deleted. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-10 mb-10 grid max-w-[40rem] gap-4">
      <h2 className="text-[24px] leading-tight font-bold text-ink">Delete guest details</h2>
      <p className="text-[18px] text-ink">
        This removes every guest's name, email, messages, links and signed-in devices. Each guest
        becomes "Guest" and a number. The gifts and cash choices stay, and so do suggestion titles.
        You cannot undo this. Take a backup first. See the runbook.
      </p>
      <p className="text-[18px] font-semibold text-ink">
        {available
          ? `Available since ${DELETE_AFTER_LABEL}`
          : `Available from ${DELETE_AFTER_LABEL}`}
      </p>
      <Field label="Type DELETE to confirm">
        {(props) => (
          <TextInput
            {...props}
            autoComplete="off"
            disabled={!available}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        )}
      </Field>
      {message ? (
        <p role="alert" className="font-semibold text-airmail-deep">
          {message}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={!available || busy || confirm !== "DELETE"}
          className="min-h-12 shrink-0 rounded-xl bg-airmail-deep px-5 text-[18px] font-bold text-white disabled:opacity-60"
        >
          Delete guest details
        </button>
        {counts ? (
          <p role="status" className="text-[16px] font-semibold text-ink">
            Deleted details for {counts.guests} guests. Removed {counts.devices} devices,{" "}
            {counts.links} links and {counts.emails} emails.
          </p>
        ) : null}
      </div>
    </form>
  );
}

function AdminSettingsPage() {
  const settings = Route.useLoaderData();
  return (
    <>
      <h1 className="mt-3 text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-ink">
        Settings
      </h1>
      <TextForm initial={settings} />
      <PinForm />
      <DeleteGuestsForm />
    </>
  );
}
