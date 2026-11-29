import type { EmailMessage } from "./email";

type Content = Omit<EmailMessage, "to">;

const SIGN_OFF = "Ayesha & Mughees";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function build({
  subject,
  intro,
  url,
  outro,
}: {
  subject: string;
  intro: readonly string[];
  url: string;
  outro: readonly string[];
}): Content {
  const paragraphs = [...intro, url, ...outro, SIGN_OFF];
  const html = [
    ...intro.map((line) => `<p>${escapeHtml(line)}</p>`),
    `<p><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>`,
    ...outro.map((line) => `<p>${escapeHtml(line)}</p>`),
    `<p>${escapeHtml(SIGN_OFF)}</p>`,
  ].join("");
  return {
    subject,
    text: paragraphs.join("\n\n"),
    html: `<!doctype html><html><body>${html}</body></html>`,
  };
}

/** Builds the email that carries a guest's manage link. */
export function manageLinkEmail({ url }: { url: string }): Content {
  return build({
    subject: "Your baby shower gifts",
    intro: ["Here is your link to see and change your gifts."],
    url,
    outro: ["The link works for 7 days. If you did not ask for it, ignore this email."],
  });
}

/** Builds the confirmation that a guest asked for after a reservation. */
export function confirmationEmail({
  name,
  itemTitle,
  kind,
  cashNote,
  url,
}: {
  name: string;
  itemTitle: string;
  kind: "gift" | "fund";
  cashNote: string;
  url: string;
}): Content {
  const what =
    kind === "gift"
      ? `Thank you. You are bringing ${itemTitle}.`
      : `Thank you. You are giving cash to ${itemTitle}.`;
  return build({
    subject: "Your baby shower gift",
    intro: [
      `Hello ${name},`,
      what,
      ...(kind === "fund" && cashNote ? [cashNote] : []),
      "Use this link to see or change your gifts.",
    ],
    url,
    outro: ["The link works for 7 days."],
  });
}
