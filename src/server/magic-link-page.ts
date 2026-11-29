export type LinkProblem = "invalid" | "locked";

const COPY = {
  invalid: {
    status: 404,
    title: "This link has expired or is wrong",
    body: "Your personal link may be old, or it may have been copied wrongly. Enter the family PIN to get back to the list.",
  },
  locked: {
    status: 429,
    title: "Too many tries",
    body: "Please wait 15 minutes. Then try your link again, or enter the family PIN.",
  },
} satisfies Record<LinkProblem, { status: number; title: string; body: string }>;

/** Renders a static page. The CSP blocks inline styles, so it links the app stylesheet. */
export function linkProblemResponse({
  problem,
  cssHref,
}: {
  problem: LinkProblem;
  cssHref: string;
}): Response {
  const { status, title, body } = COPY[problem];
  const html = `<!doctype html>
<html lang="en-ZA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>${title} · Baby Khan</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="stylesheet" href="${cssHref}">
</head>
<body>
<main class="mx-auto max-w-[26rem] px-5 pt-10 pb-12">
<h1 class="text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-ink">${title}</h1>
<p class="mt-3 text-[18px] text-ink">${body}</p>
<a href="/pin" class="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed">Enter the family PIN</a>
</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
