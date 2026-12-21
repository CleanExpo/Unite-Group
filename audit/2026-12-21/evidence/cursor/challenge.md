# Cursor challenge report — 21/12/2026

Commit `0c9a84ed44c8bc315dbc73aec842932da26bf174`. Target `http://localhost:3017`. Stand-in store `http://127.0.0.1:54397`.

Phase 2. All 63 runnable cells were walked again in Playwright at 1440, 768 and 390. Result: 60 PASS, 3 FAIL. Screenshots: `evidence/cursor/<cell id>.jpg`. Runs: `cursor-runs.json`.

Persistence cells, J6 happy, J7 happy, and all of J8 were left out because `matrix.json` records a blocker. J7 unexpected is not in this run.

## Four attempts

### 1. A lead is saved only for a 201 with an id

Steps, on `/get-a-website`, `/contact`, `/grow`, `/cards/order` and `/video/ten-clips`:
1. Fill the form with a unique `@example.test` email.
2. Intercept `POST /api/leads` and answer with a 200 HTML page, then an empty 201, then a dropped connection.
3. Read the words on screen and the stand-in rows.

What happened: none of those five forms thanked the visitor. HTML 200 and empty 201 showed `Something went wrong on our side, so we cannot be sure your details were saved. Please try again.` A dropped connection showed `Could not reach us. Check your connection and try again.` Nothing was stored. The thanks page on J1 did not open.

The same three replies were then tried on `/cards/thanks?session_id=`. A 200 HTML page and an empty 201 both showed `Got it, thank you.` Nothing was stored. A dropped connection showed `Could not reach us. Check your connection and try again.` and did not say the details were held.

### 2. Typed length limits

Steps:
1. Paste 301 characters into the name box and 3,601 characters into the message box (1,501 into J1 services).
2. Read the box, send the form, and read the stored `crm_leads` row.

What happened: every one-line name box kept 256 characters. Contact, grow, card order and ten-clips kept 3,500 characters in the message. J1 kept 1,500 characters in services. The stored name matched the box. The stored message held everything the message box showed. Ten-clips stored 3,517 characters because the form adds an `Offer:` line in front of the 3,500 character note.

### 3. `/cards/manage`

Steps:
1. Open a bad `#k=` link, then change only the fragment to a good owner token in the same tab.
2. Hold the first load, change the fragment to a second account, then release the first reply.
3. Hold a save, and try to type in Phone.
4. After a real load, answer the save with HTTP 200 and `{}`.

What happened: the bad link said it was not valid; the good link opened `Your Business Pack account`. The late first reply did not replace `Second Account Pty`. During the save, Phone and Save business details were disabled and typing was blocked. The 200 that was not an account showed `Something went wrong. Please try again.` and did not say Saved.

### 4. Pages at 390 wide

Steps: open `/get-a-website`, `/contact`, `/grow`, `/cards/order`, `/video/ten-clips`, `/cards/thanks`, `/auth/login`, `/portal` and a published `/c/<slug>` at 390 by 844, and read the phone cell screenshots.

What happened: no page scrolled sideways. Visible headings, buttons and fields sat inside the 390 px width. The skip link sits off-screen on purpose. On the public forms the privacy line still breaks `contact@unite-group.in` after `unite-`. Sign-in outage still shows `Failed to fetch`. Card enquiry outage still shows `could not check the card`. Owner phone refusal still shows `Please check phone.`

## Defects

### 1. Sign-in outage shows “Failed to fetch” (high)

Cells: `J6-founder-desktop-unexpected`, `J6-founder-tablet-unexpected`, `J6-founder-phone-unexpected`. FAIL.

Steps:
1. Open `/auth/login`.
2. Press **Use email instead**.
3. Type any email and password.
4. Press **SIGN IN**.

What a person sees: `Failed to fetch`. The security policy blocks the local sign-in stand-in. The page does not say in plain words that sign-in cannot be reached.

Source: `apps/web/src/app/(auth)/auth/login/page.tsx` line 113. CSP `connect-src` is `apps/web/src/proxy.ts` line 57.

### 2. Card details form thanks the buyer for a 200 or empty 201 (high)

Not a matrix cell FAIL. Found in attempt 1.

Steps:
1. Open `/cards/thanks?session_id=` for a seeded paid order.
2. Fill the form.
3. Make `POST /api/cards/intake` answer 200 with an HTML page, or 201 with an empty body.

What a person sees: `Got it, thank you.` The stand-in holds no intake row.

Source: `apps/web/src/app/cards/thanks/intake-form.tsx` line 55 (`if (res.ok)`).

### 3. Card enquiry outage uses lowercase system wording (medium)

Cells: J3 unexpected PASS on the journey checks. GET `/c/<slug>` answered 500. The browser POST stayed 200 because the server action returns the error in the payload.

What a person sees: `could not check the card`, then `Your enquiry was not saved...`.

Source: `apps/web/src/lib/card/enquiry.ts` line 61. Shown by `apps/web/src/app/c/[slug]/enquiry-form.tsx` lines 103–105.

### 4. Blank card enquiry can show “invalid message” (medium)

JOURNEYS.md asks for words a customer understands. Claude’s J3 invalid screenshots show `invalid message` after a spaces-only ask.

Source: `apps/web/src/lib/card/enquiry.ts` line 56.

### 5. Wrong password shows “Invalid login credentials” (medium)

J6 invalid still PASS: the password was refused and the person stayed signed out. The wording is program text.

Source: `apps/web/src/app/(auth)/auth/login/page.tsx` line 113.

### 6. Bad business phone is refused with “Please check phone.” (low)

J5 owner invalid PASS. The refusal is visible. The wording uses the field name `phone`.

Source: `apps/web/src/lib/card/staff-actions.ts` line 125.

### 7. Privacy notice email wraps mid-address on a phone (low)

Seen on J1 phone screenshots at 390. `contact@unite-` sits at the end of one line and `group.in` on the next.

Source: `apps/web/src/lib/legal/collection-notice.ts` line 23.

## Other auditor screenshots

Each file in `evidence/claude/` was read. Support means the picture shows the journey result JOURNEYS.md asks for. A picture of one step can still support a cell when that step is the visible outcome.

| Cell | Supports JOURNEYS.md? | Note |
|---|---|---|
| J1-*-happy | yes | Thanks page: We have your answers. |
| J1-*-invalid | yes | Please enter your name. |
| J1-*-unexpected | yes | Cannot be sure the details were saved. |
| J2-desktop-happy, J2-tablet-happy, J2-phone-happy | no | Footer only. No confirmation that a form stored a lead. |
| J2-*-invalid | yes | Please enter your name. |
| J2-*-unexpected | yes | Cannot be sure the details were saved. |
| J3-*-happy | yes | Saved reference, Call, business not notified yet. |
| J3-*-invalid | no | Shows `invalid message`. Does not show the unknown-card 404. |
| J3-*-unexpected | partial | Enquiry not saved, typed ask kept on tablet. Wording is `could not check the card`. |
| J4-*-happy | yes | Got it, thank you. |
| J4-*-invalid | yes | Could not find the payment / use the email paid with. Phone shot cuts the last line of that sentence. |
| J4-*-unexpected | yes | Something went wrong. Please try again. |
| J5-owner-*-happy | no | Phone value is on the form. Saved. is not visible. Staff card and new link are not in the picture. |
| J5-owner-*-invalid | partial | Please check phone. Bad link and pasting a good link in the same tab are not in the picture. |
| J5-owner-*-unexpected | yes | Try again, link not called invalid. |
| J5-staff-*-happy | yes | Public card shows the staff name. |
| J5-staff-*-invalid | partial | Please check staff name. Unset card and the 403 business change are not in the picture. |
| J5-staff-*-unexpected | yes | Outage line, typed name kept. |
| J6-*-invalid | partial | Password refused. Wording is Invalid login credentials. Signed-out redirect is not in the picture. |
| J6-*-unexpected | no | Failed to fetch is not plain words that sign-in cannot be reached. |
| J7-*-invalid | yes | Portal sign-in, no password box, Enter your email first. |

Challenged cells: `J2-visitor-desktop-happy`, `J2-visitor-tablet-happy`, `J2-visitor-phone-happy`, `J3-visitor-desktop-invalid`, `J3-visitor-tablet-invalid`, `J3-visitor-phone-invalid`, `J5-owner-desktop-happy`, `J5-owner-tablet-happy`, `J5-owner-phone-happy`, `J6-founder-desktop-unexpected`, `J6-founder-tablet-unexpected`, `J6-founder-phone-unexpected`.

The J2 happy pictures do not show that any of the four forms confirmed a stored lead. The J3 invalid pictures show program wording and omit the unknown-card page. The J5 owner happy pictures do not show that the person can see the save. The J6 unexpected pictures show the outage defect itself.

Grounded 21/12/2026: 63 cells walked against the production build at `0c9a84ed44c8bc315dbc73aec842932da26bf174` on localhost:3017 — `audit/2026-12-21/cursor-runs.json`.
Waterline: audit report only; not a delivery claim.

## J7 client portal unexpected — 21/12/2026

`JOURNEYS.md` still lists J7 unexpected as not in this run. These three cells were walked after that report, on the same commit and the same server at `http://localhost:3017`. The security policy was left on.

Cells: `J7-client-desktop-unexpected`, `J7-client-tablet-unexpected`, `J7-client-phone-unexpected`. Result: FAIL at 1440, 768 and 390.

Steps:
1. Open `/portal` signed out. The site sent the browser to `/auth/login?redirectTo=%2Fportal`.
2. Type an `@example.test` email.
3. Press **Email me a sign-in link**.

The outage: the page Content-Security-Policy `connect-src` does not allow `http://127.0.0.1:54397`. The console on each device said the call to `http://127.0.0.1:54397/auth/v1/otp?redirect_to=http://localhost:3017/api/auth/callback?next=%2Fportal` was blocked. The network list showed no request that reached the stand-in. The stand-in itself was up: `GET /auth/v1/otp` from this machine answered 401.

What a customer sees: `If an account exists for that email, a sign-in link is on its way. Open it in this browser.`

That sentence is not true. No sign-in request left the browser, so no link could be on its way. The page does not say that sign-in cannot be reached.

Source: `apps/web/src/app/(auth)/auth/login/page.tsx` `handleEmailLink`, lines 121–143. The handler calls `signInWithOtp`, swallows a thrown failure with `.catch(() => undefined)`, ignores the returned result, and always sets that notice. CSP `connect-src` is `apps/web/src/proxy.ts` line 57.

Screenshots: `evidence/cursor/J7-client-desktop-unexpected.jpg`, `evidence/cursor/J7-client-tablet-unexpected.jpg`, `evidence/cursor/J7-client-phone-unexpected.jpg`.

Grounded 21/12/2026: J7 unexpected walked at 1440, 768 and 390 against `0c9a84ed44c8bc315dbc73aec842932da26bf174` on localhost:3017 — console CSP block on `/auth/v1/otp`, notice still claims a link is on its way.
Waterline: audit report only; not a delivery claim.
