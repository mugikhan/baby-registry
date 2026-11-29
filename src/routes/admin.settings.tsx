import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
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
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    try {
      const result = await saveAdminSettings(values);
      if (result.ok) {
        setValues(result.settings);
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
      <Field label="Page heading" error={errors["title"]}>
        {(props) => (
          <TextInput
            {...props}
            value={values.title}
            onChange={(event) => setValues({ ...values, title: event.target.value })}
          />
        )}
      </Field>
      <Field label="Welcome message" error={errors["welcome"]} hint="Shown under the heading.">
        {(props) => (
          <TextArea
            {...props}
            value={values.welcome}
            onChange={(event) => setValues({ ...values, welcome: event.target.value })}
          />
        )}
      </Field>
      <Field label="How to give cash" error={errors["cashNote"]}>
        {(props) => (
          <TextArea
            {...props}
            value={values.cashNote}
            onChange={(event) => setValues({ ...values, cashNote: event.target.value })}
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

function PinForm() {
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    try {
      const result = await changeFamilyPin({ pin, confirm });
      if (result.ok) {
        setPin("");
        setConfirm("");
        setErrors({});
        setSaved(true);
      } else {
        setErrors(result.errors);
      }
    } catch {
      setErrors({ form: "The PIN was not changed. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-10 grid max-w-[40rem] gap-4">
      <h2 className="text-[24px] leading-tight font-bold text-ink">Change family PIN</h2>
      <p className="text-[18px] text-ink">
        Every guest must enter the new PIN within a minute. Guests keep their reserved gifts.
      </p>
      <Field label="New PIN" error={errors["pin"]}>
        {(props) => (
          <TextInput
            {...props}
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={pin}
            onChange={(event) => setPin(event.target.value)}
          />
        )}
      </Field>
      <Field label="Enter the new PIN again" error={errors["confirm"]}>
        {(props) => (
          <TextInput
            {...props}
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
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
          Change PIN
        </button>
        {saved ? (
          <p role="status" className="text-[16px] font-semibold text-ink">
            PIN changed. The invite message now shows the new PIN.
          </p>
        ) : null}
      </div>
    </form>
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
