# Cursor independent audit findings — 21/12/2026

Commit `10356afb7f66cc0d072720ec7903f10cfaf883b1`. Target `http://localhost:3017`. Stand-in store `http://127.0.0.1:54397`.

Blind phase. 63 cells with a `runs` key were walked in Playwright at 1440, 768 and 390. Result: 60 PASS, 3 FAIL. Screenshots: `evidence/cursor/<cell id>.jpg`. Runs: `cursor-runs.json`.

Persistence cells, J6 happy, J7 happy, and all of J8 were skipped because `matrix.json` records a blocker. J7 unexpected is not in this run.

## Defects

### 1. Sign-in outage shows “Failed to fetch” (high)

Cells: `J6-founder-desktop-unexpected`, `J6-founder-tablet-unexpected`, `J6-founder-phone-unexpected`. FAIL.

Steps:
1. Open `http://localhost:3017/auth/login`.
2. Press **Use email instead**.
3. Type any email and password.
4. Press **SIGN IN**.

What a person sees: a red banner that says `Failed to fetch`. The site security policy blocks the browser call to the local sign-in stand-in, which is the outage for this cell. The page does not say in plain words that sign-in cannot be reached.

Source: `apps/web/src/app/(auth)/auth/login/page.tsx` line 113 (`setError(error.message)`). CSP `connect-src` is set in `apps/web/src/proxy.ts` line 57.

### 2. Wrong password shows “Invalid login credentials” (medium)

Cells: J6 invalid still PASS, because the password was refused and the person stayed signed out. The wording is program text.

Steps:
1. Open `/auth/login` with CSP bypassed so the stand-in can answer.
2. Press **Use email instead**.
3. Type an email and a wrong password.
4. Press **SIGN IN**.

What a person sees: `Invalid login credentials`.

Source: `apps/web/src/app/(auth)/auth/login/page.tsx` line 113. The stand-in returns that message from `/auth/v1/token`.

### 3. Card enquiry outage uses lowercase system wording (medium)

Cells: J3 unexpected PASS on the journey checks (never “card not found”, never “sent”, typed text kept, retry stored one row). The words on screen are still poor.

Steps:
1. Open a published card at `/c/<slug>`.
2. Fill the enquiry and wait three seconds.
3. Make the stand-in answer 503 for that enquiry text.
4. Press **Send enquiry**.

What a person sees: `could not store the enquiry`, then `Your enquiry was not saved...`. The first line is lowercase and sounds like a log. The browser POST to `/c/<slug>` stayed 200 because the server action returns the error in the payload; the stand-in itself answered 503.

Source: `apps/web/src/lib/card/enquiry.ts` line 73. Shown by `apps/web/src/app/c/[slug]/enquiry-form.tsx` lines 103–105.

### 4. Changing only the `#k=` part of `/cards/manage` does not load the new link (medium)

Outside the cell checks, found while walking J5.

Steps:
1. Open `/cards/manage#k=<bad-or-old-token>` and wait until the page answers.
2. In the same tab, change the address to `/cards/manage#k=<good-token>` without a full reload.

What a person sees: the old answer stays. A bad link still says it is not valid after a good token is pasted. A full reload then opens the good link.

Source: `apps/web/src/app/cards/manage/manage-view.tsx` lines 125–129. `useSyncExternalStore` is subscribed to `subscribeNothing`, so a hash change does not re-read `k`.

### 5. Privacy notice email wraps mid-address on a phone (low)

Seen on J1, J2, J3 and J4 phone screenshots.

What a person sees: `contact@unite-` at the end of one line and `group.in` on the next.

Source: collection notice copy in `apps/web/src/lib/legal/collection-notice.ts`, rendered on the public forms.

### 6. Bad business phone is refused with “Please check phone.” (low)

Cells: J5 owner invalid PASS. The refusal is visible. The wording is terse and uses the field name `phone`.

Steps:
1. Open a valid owner manage link.
2. Set Phone to `not-a-phone`.
3. Press **Save business details**.

What a person sees: `Please check phone.`

Source: `apps/web/src/lib/card/staff-actions.ts` line 125.

## Cells not run

These matrix rows have a `blocker` and no `runs` key, so they were left out:

- Every `*-persistence` cell: needs a real schema and a signed-in founder.
- `J6-founder-*-happy`: needs a seeded test founder who can sign in.
- `J7-client-*-happy`: needs a seeded test client who can sign in.
- Every J8 cell: needs Stripe test-mode keys.

J7 unexpected is marked “not in this run” in `JOURNEYS.md`.

## Other observations

- J1 and J2 invalid: blank name and malformed email were stopped by the browser’s own required/email checks. A name of spaces reached the server and the page said `Please enter your name.` Nothing was stored.
- J1 happy: a double press stored exactly one lead; the thanks page survived refresh.
- J2 happy: contact, grow, `/cards/order` and `/video/ten-clips` each stored one lead. Contact, grow and ten-clips used `unite-smb`; the card order form used `unite-cards`.
- J3 happy: Call used `tel:` plus the stored phone; the receipt reference matched the stored row; the page said the business is not notified yet.
- J4 happy: details stored once; a second send said `We already have your details for this order`.
- J6 invalid: signed-out `/founder/command-centre` redirected to `/auth/login`; `/api/contacts` answered 307 to sign-in and handed over no contact rows.
- J7 invalid: `/portal` redirected to sign-in with no password box; empty email said `Enter your email first.`
- Email is not sent in this environment: no mail key is set. The stand-in is not the real schema.

Grounded 21/12/2026: 63 cells walked against the production build at `10356afb7f66cc0d072720ec7903f10cfaf883b1` on localhost:3017 — `audit/2026-12-21/cursor-runs.json`.
Waterline: audit report only; not a delivery claim.
