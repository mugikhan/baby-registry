import { useState } from "react";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { HomePageEditor, type HomePageDraft } from "@/components/admin/HomePageEditor";
import { HomeSections } from "@/components/home/HomeSections";
import { PreviewList, PreviewSuggest } from "@/components/home/PreviewSlots";
import { fetchAdminSettings, saveAdminSettings } from "@/lib/admin-api";
import type { FieldErrors } from "@/lib/admin-items";

export const Route = createFileRoute("/admin/page")({
  ssr: false,
  loader: () => fetchAdminSettings(),
  head: () => ({ meta: [{ title: "Front page · Baby Khan" }] }),
  component: AdminFrontPage,
});

const adminRoute = getRouteApi("/admin");

const solidButton =
  "min-h-12 shrink-0 rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed disabled:opacity-60";

function AdminFrontPage() {
  const settings = Route.useLoaderData();
  const { suggestionsEnabled } = adminRoute.useLoaderData();
  const [draft, setDraft] = useState<HomePageDraft>({
    title: settings.title,
    welcome: settings.welcome,
    sections: settings.homePage.sections,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [playToken, setPlayToken] = useState(0);
  const heading = draft.sections.find((section) => section.kind === "heading");
  const canPlay = heading?.kind === "heading" && heading.visible && heading.motion;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    try {
      const result = await saveAdminSettings({
        title: draft.title,
        welcome: draft.welcome,
        homePage: { sections: draft.sections },
      });
      if (result.ok) {
        setDraft({
          title: result.settings.title,
          welcome: result.settings.welcome,
          sections: result.settings.homePage.sections,
        });
        setErrors({});
        setSaved(true);
      } else {
        setErrors(result.errors);
      }
    } catch {
      setErrors({ form: "The front page was not saved. Try again." });
    } finally {
      setBusy(false);
    }
  }

  const formError = errors["form"] ?? errors["homePage"];

  return (
    <>
      <h1 className="mt-3 text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-ink">
        Front page
      </h1>
      <div className="mt-6 grid gap-8 min-[1100px]:grid-cols-2 min-[1100px]:items-start">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <HomePageEditor
            draft={draft}
            errors={errors}
            suggestionsEnabled={suggestionsEnabled}
            onChange={(next) => {
              setSaved(false);
              setDraft(next);
            }}
          />
          {formError ? (
            <p role="alert" className="font-semibold text-airmail-deep">
              {formError}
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
        <section
          aria-labelledby="preview-heading"
          className="grid gap-3 min-[1100px]:sticky min-[1100px]:top-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="preview-heading" className="text-[24px] font-bold text-ink">
              Preview
            </h2>
            <button
              type="button"
              disabled={!canPlay}
              onClick={() => setPlayToken((token) => token + 1)}
              className="min-h-12 rounded-xl border-2 border-ocean px-4 text-[18px] font-bold text-ocean hover:bg-ground-deep disabled:opacity-40"
            >
              Play the opening
            </button>
          </div>
          <div
            inert
            data-testid="front-page-preview"
            className="rounded-[10px] border-2 border-ocean-muted bg-ground p-5 min-[1100px]:max-h-[calc(100vh-8rem)] min-[1100px]:overflow-auto"
          >
            <HomeSections
              preview
              sections={draft.sections}
              title={draft.title}
              welcome={draft.welcome}
              suggestionsEnabled={suggestionsEnabled}
              playToken={playToken}
              list={<PreviewList />}
              suggest={<PreviewSuggest />}
            />
          </div>
        </section>
      </div>
    </>
  );
}
