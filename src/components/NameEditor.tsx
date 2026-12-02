import { useState, type FormEvent } from "react";
import { Check, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GuestNameSchema } from "@/lib/guest-name";
import { renameGuest } from "@/lib/your-gifts-api";

type NameEditorProps = {
  name: string;
  onRenamed: () => void;
  onSignedOut: () => void;
};

type Feedback = { tone: "ok" | "problem"; text: string } | null;

export function NameEditor({ name, onRenamed, onSignedOut }: NameEditorProps) {
  const [value, setValue] = useState(name);
  const [syncedName, setSyncedName] = useState(name);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  // Follow a rename from elsewhere without a remount, which would wipe "Name saved".
  if (name !== syncedName) {
    setSyncedName(name);
    if (value === syncedName) setValue(name);
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const parsed = GuestNameSchema.safeParse(value);
    if (!parsed.success) {
      setFeedback({ tone: "problem", text: "Enter your name, up to 40 letters." });
      return;
    }
    setSaving(true);
    const outcome = await renameGuest(parsed.data);
    setSaving(false);
    if (outcome === "signed-out") {
      onSignedOut();
      return;
    }
    if (outcome === "failed") {
      setFeedback({ tone: "problem", text: "That did not work. Please try again." });
      return;
    }
    setValue(parsed.data);
    setFeedback({ tone: "ok", text: "Name saved" });
    onRenamed();
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="rounded-[10px] bg-sand p-4">
      <label htmlFor="your-name" className="text-[16px] font-semibold text-ink">
        Your name
      </label>
      <p className="mt-1 text-[16px] text-ocean-muted">This is the name other guests see.</p>
      <div className="mt-2 flex gap-2.5">
        <input
          id="your-name"
          name="name"
          type="text"
          autoComplete="name"
          maxLength={40}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setFeedback(null);
          }}
          className="h-12 min-w-0 flex-1 rounded-2xl border-2 border-ocean bg-white px-4 text-[18px] text-ink"
        />
        <Button
          type="submit"
          disabled={saving}
          className="h-12 min-w-[88px] rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed disabled:bg-stone-deep disabled:text-ocean-muted disabled:opacity-100"
        >
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
      <p
        role={feedback?.tone === "problem" ? "alert" : "status"}
        className="mt-2 flex min-h-6 items-center gap-2 text-[16px] font-semibold text-ink"
      >
        {feedback ? (
          <>
            {feedback.tone === "ok" ? (
              <Check aria-hidden="true" className="size-5 shrink-0" />
            ) : (
              <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
            )}
            {feedback.text}
          </>
        ) : null}
      </p>
    </form>
  );
}
