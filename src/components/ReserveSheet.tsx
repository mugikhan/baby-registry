import { useEffect, useRef, useState, type FormEvent } from "react";
import { CircleAlert, Heart } from "lucide-react";
import { ManageLinkButton } from "@/components/ManageLinkButton";
import { Button } from "@/components/ui/button";
import type { FundForm, GiftForm, SheetState } from "@/lib/use-reserve-flow";
import type { GuestListFund, GuestListGift } from "@/lib/guest-list";

type ReserveSheetProps = {
  sheet: SheetState;
  knownName: string | null;
  emailEnabled: boolean;
  onSubmit: (item: GuestListGift, form: GiftForm) => void;
  onSubmitFund: (item: GuestListFund, form: FundForm) => void;
  onClose: () => void;
};

const primary =
  "h-12 w-full rounded-xl bg-ocean text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed";
const outline =
  "h-12 w-full rounded-xl border-2 border-ocean bg-transparent text-[18px] font-bold text-ocean hover:bg-sand-deep";

const field = "h-12 w-full rounded-2xl border-2 border-ocean bg-white px-4 text-[18px] text-ink";

function ConfirmTick({
  id,
  checked,
  onChange,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label htmlFor={id} className="flex min-h-12 items-center gap-3 text-[16px] text-ink">
      <input
        id={id}
        name="confirm"
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-6 shrink-0 accent-ocean"
      />
      Send me a confirmation
    </label>
  );
}

function NameForm({
  item,
  emailEnabled,
  saving,
  error,
  onSubmit,
  onClose,
}: {
  item: GuestListGift;
  emailEnabled: boolean;
  saving: boolean;
  error: string | null;
  onSubmit: ReserveSheetProps["onSubmit"];
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState(false);
  const trimmed = name.trim();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (trimmed && !saving) {
      onSubmit(item, {
        name: trimmed,
        email: email.trim(),
        confirm: confirm && email.trim() !== "",
      });
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <h2 id="reserve-title" className="text-[20px] leading-tight font-bold text-ink">
        I'll bring {item.title}
      </h2>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="reserve-name" className="text-[16px] font-semibold text-ink">
          Your name
        </label>
        <input
          id="reserve-name"
          name="name"
          type="text"
          autoComplete="name"
          maxLength={40}
          required
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-describedby="reserve-note"
          className="h-12 w-full rounded-2xl border-2 border-ocean bg-white px-4 text-[18px] text-ink"
        />
        <p id="reserve-note" className="text-[16px] text-ocean-muted">
          We use your name to show who's bringing what, and your email only for what you ask us to
          send.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="reserve-email" className="text-[16px] font-semibold text-ink">
          Your email (optional)
        </label>
        <input
          id="reserve-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={field}
        />
      </div>
      {emailEnabled && email.trim() ? (
        <ConfirmTick id="reserve-confirm" checked={confirm} onChange={setConfirm} />
      ) : null}
      {error ? (
        <p role="alert" className="flex items-center gap-2 text-[16px] font-semibold text-ink">
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2.5">
        <Button
          type="submit"
          disabled={!trimmed || saving}
          className={`${primary} disabled:bg-stone-deep disabled:text-ocean-muted disabled:opacity-100`}
        >
          {saving ? "Reserving…" : "Reserve this gift"}
        </Button>
        <Button type="button" onClick={onClose} className={outline}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function FundForm({
  item,
  knownName,
  emailEnabled,
  saving,
  error,
  onSubmit,
  onClose,
}: {
  item: GuestListFund;
  knownName: string | null;
  emailEnabled: boolean;
  saving: boolean;
  error: string | null;
  onSubmit: ReserveSheetProps["onSubmitFund"];
  onClose: () => void;
}) {
  const [name, setName] = useState(knownName ?? "");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  const trimmed = name.trim();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (trimmed && !saving) {
      onSubmit(item, {
        name: trimmed,
        email: email.trim(),
        message: message.trim(),
        confirm: confirm && email.trim() !== "",
      });
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <h2 id="reserve-title" className="text-[20px] leading-tight font-bold text-ink">
        Give cash to {item.title}
      </h2>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="fund-name" className="text-[16px] font-semibold text-ink">
          Your name
        </label>
        <input
          id="fund-name"
          name="name"
          type="text"
          autoComplete="name"
          maxLength={40}
          required
          autoFocus={!knownName}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={field}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="fund-email" className="text-[16px] font-semibold text-ink">
          Your email (optional)
        </label>
        <input
          id="fund-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={field}
        />
      </div>
      {emailEnabled && email.trim() ? (
        <ConfirmTick id="fund-confirm" checked={confirm} onChange={setConfirm} />
      ) : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="fund-message" className="text-[16px] font-semibold text-ink">
          A message (optional)
        </label>
        <textarea
          id="fund-message"
          name="message"
          rows={3}
          maxLength={280}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          aria-describedby="fund-note"
          className="w-full rounded-2xl border-2 border-ocean bg-white px-4 py-3 text-[18px] text-ink"
        />
        <p id="fund-note" className="text-[16px] text-ocean-muted">
          We only use these so the family can thank you. Nobody else sees them.
        </p>
      </div>
      {error ? (
        <p role="alert" className="flex items-center gap-2 text-[16px] font-semibold text-ink">
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2.5">
        <Button
          type="submit"
          disabled={!trimmed || saving}
          className={`${primary} disabled:bg-stone-deep disabled:text-ocean-muted disabled:opacity-100`}
        >
          {saving ? "Saving…" : "I'm giving cash"}
        </Button>
        <Button type="button" onClick={onClose} className={outline}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Message({
  icon,
  title,
  body,
  onClose,
  offerLink = false,
}: {
  icon: "heart" | "alert";
  title: string;
  body: string;
  onClose: () => void;
  offerLink?: boolean;
}) {
  const Icon = icon === "heart" ? Heart : CircleAlert;
  return (
    <div className="flex flex-col gap-4">
      <h2
        id="reserve-title"
        className="flex items-center gap-2 text-[20px] leading-tight font-bold text-ink"
      >
        <Icon aria-hidden="true" className="size-6 shrink-0" />
        {title}
      </h2>
      <p className="text-[18px] text-ink">{body}</p>
      {offerLink ? <ManageLinkButton /> : null}
      <Button type="button" onClick={onClose} className={primary} autoFocus>
        Done
      </Button>
    </div>
  );
}

export function ReserveSheet({
  sheet,
  knownName,
  emailEnabled,
  onSubmit,
  onSubmitFund,
  onClose,
}: ReserveSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = sheet.kind !== "closed";

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="reserve-title"
      onClose={onClose}
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-[10px] border-0 bg-sand p-5 pb-8 text-ink shadow-[0_-1px_2px_rgb(15_76_110/0.25)] backdrop:bg-ink/50"
    >
      {sheet.kind === "asking" ? (
        <NameForm
          key={sheet.item.id}
          item={sheet.item}
          emailEnabled={emailEnabled}
          saving={sheet.saving}
          error={sheet.error}
          onSubmit={onSubmit}
          onClose={onClose}
        />
      ) : null}
      {sheet.kind === "done" ? (
        <Message
          icon="heart"
          title="It's reserved for you"
          body={`${sheet.item.title} is yours. Nobody else can take it.`}
          onClose={onClose}
          offerLink
        />
      ) : null}
      {sheet.kind === "giving" ? (
        <FundForm
          key={sheet.item.id}
          item={sheet.item}
          knownName={knownName}
          emailEnabled={emailEnabled}
          saving={sheet.saving}
          error={sheet.error}
          onSubmit={onSubmitFund}
          onClose={onClose}
        />
      ) : null}
      {sheet.kind === "gave" ? (
        <Message
          icon="heart"
          title="Thank you"
          body={sheet.cashNote || `You're giving cash to ${sheet.item.title}.`}
          onClose={onClose}
          offerLink
        />
      ) : null}
      {sheet.kind === "lost" ? (
        <Message
          icon="alert"
          title="Someone just took this"
          body="Another guest reserved it a moment ago. Please pick another gift."
          onClose={onClose}
        />
      ) : null}
    </dialog>
  );
}
