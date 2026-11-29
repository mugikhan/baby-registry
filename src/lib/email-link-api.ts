export type EmailLinkOutcome =
  | { kind: "accepted" }
  | { kind: "limited" }
  | { kind: "invalid" }
  | { kind: "check-failed" }
  | { kind: "signed-out" }
  | { kind: "failed" };

export async function postEmailLink({
  email,
  turnstileToken,
}: {
  email: string;
  turnstileToken: string;
}): Promise<EmailLinkOutcome> {
  try {
    const response = await fetch("/api/me/email-link", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, turnstileToken }),
    });
    if (response.status === 202) return { kind: "accepted" };
    if (response.status === 429) return { kind: "limited" };
    if (response.status === 400) return { kind: "invalid" };
    if (response.status === 403) return { kind: "check-failed" };
    if (response.status === 401) return { kind: "signed-out" };
    return { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
