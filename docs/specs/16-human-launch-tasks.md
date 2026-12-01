# Spec 16: Human launch tasks

Slice 16 of the [PRD](../../Baby%20Registry%20—%20PRD.md) delivery plan. It collects every step that needs a person: DNS, third-party sign-ups, real content, real-phone QA and the invites. Slices 1–15 are built and deployed. Status: waiting on the organisers.

Do the steps in order. A step marked **(code)** needs a small change and a PR afterwards. An agent can make that change once the person has done the part before it.

## 1. Guest domain

- [x] In Cloudflare, open Workers & Pages → `baby-registry` (the Pages project) → Custom domains, and add `registry.mugikhan.com`.
- [x] In Route 53, add a CNAME record: `registry` → `baby-registry-161.pages.dev`, TTL 300.
- [x] Wait until Cloudflare shows the domain as Active with a certificate.
- [x] Run `PROXY_URL=https://registry.mugikhan.com pnpm smoke:proxy`. It must pass.
- [x] In Cloudflare Turnstile, add `registry.mugikhan.com` and `baby-registry-161.pages.dev` to the production widget's hostnames. Without this the PIN form refuses every guest on the new domain.
- [x] **(code)** In `alchemy.run.ts`, set production's `GUEST_ORIGIN` to `https://registry.mugikhan.com`, and point the CI smoke test at it. Manage links, invites and emails then use the short address.

Done on 1 Dec 2026. The smoke test passes against `https://registry.mugikhan.com`.

## 2. Email through Amazon SES

Region `af-south-1`. The code that sends through SES is in place: production uses `EMAIL_MODE=ses` and reads both keys from the GitHub secrets.

- [x] The identity `mail.mugikhan.com` is verified in SES with Easy DKIM.
- [x] The custom MAIL FROM domain is `bounce.mail.mugikhan.com`, with fallback to the default MAIL FROM on failure.
- [x] DMARC is published for `mail.mugikhan.com`.
- [x] Create an IAM user with an access key. Its policy allows only `ses:SendEmail`, with the From address limited to `registry@mail.mugikhan.com`.
- [x] Add the GitHub secrets `AWS_SES_ACCESS_KEY_ID` and `AWS_SES_SECRET_ACCESS_KEY`. The `deploy-production` job passes them to Alchemy.
- [ ] After the deploy, reserve a test gift with your own email and tick "Send me a confirmation". Check that the email arrives, and that its headers show SPF and DKIM pass.
- [ ] Release that test reservation from the CMS guest list.

## 3. Real content

1. In the CMS, add the categories and the real gifts and funds, with photos.
2. In Settings, write the welcome message and the cash note. Bank details are fine there: D1 holds them, not the public repo.
3. Change the family PIN in Settings if the deploy secret's PIN was ever shared outside the family.
4. Open the site as a guest on a phone and read every card once.

## 4. Real-phone QA

1. On a real phone, open the WhatsApp link, enter the PIN and reserve a gift. Time it from opening the link to "It's reserved for you". It must take under 60 seconds.
2. Repeat on an older Android phone, if one is available.
3. Ask 2 older relatives, at least one aged 65 or older, to reserve a gift on their own phones without help. Note where they hesitate, and fix anything that stopped them.
4. Release the QA reservations from the CMS guest list, unless the relatives meant them.

## 5. Launch

1. Take a backup: `pnpm backup`. Keep the file off the repo and cloud drives.
2. Send the invites from the CMS "Share on WhatsApp" card, around 5 Jan 2027.

## 6. After the event

1. From 30 Apr 2027, take a backup, then press "Delete guest details" in Settings.
2. Delete that backup and every older one within 30 days.

## Done when

- registry.mugikhan.com loads over HTTPS and the proxy smoke test passes against it.
- A real email arrives and passes SPF and DKIM.
- A reservation takes under 60 seconds from the WhatsApp link on a real phone.
- 2 older relatives, one aged 65 or older, complete a reservation unaided.
- A launch backup exists, and the invites are sent.
