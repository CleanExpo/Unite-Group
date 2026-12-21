# Independent second audit — 21/12/2026

Commit under test: `39f7e5171d5fd0b67386de9d0f90f7e4eaa5b456`.
Target: `http://localhost:3017`. Database stand-in: `http://127.0.0.1:54397`.
All 66 runnable cells were re-run. Result: 60 PASS, 6 FAIL.

Founder-queue blocker F2 (Click Connect Google in the CRM Integrations panel) has been open 168 days.

## Three checks

### 1. `/cards/thanks` receipt

A 200 HTML reply, an empty 201, a 200 with `received: true`, a 202 without `received: true`, and an empty 202 did not thank the buyer. Each of those showed: "Something went wrong on our side, so we cannot be sure your details were saved. Please try again." Nothing was stored.

A 201 with `received: true` and a 202 with `received: true` did thank the buyer ("Got it, thank you.").

A normal send still works. The API answered 202 with `received: true` (the alert email is not sent in this stand-in). The buyer was thanked and one row was stored.

J4 happy cells on all three devices recorded API 202 and a stored row.

### 2. Public form confirmation in the viewport

After a successful send, with no extra scroll before the measurement, the confirmation was fully in the viewport on all four forms at 390, 768 and 1440:

| Form | desktop | tablet | phone |
|---|---|---|---|
| `/contact` | yes | yes | yes |
| `/grow` | yes | yes | yes |
| `/cards/order` | yes | yes | yes |
| `/video/ten-clips` | yes | yes | yes |

J2 happy notes record that each confirmation was fully in the viewport.

### 3. `/c/<slug>` refusals and outages

An unknown card returns 404 and says "This card is not available."
An empty enquiry is refused in a plain sentence: "Please tell us what you need (2,000 characters at most). Your enquiry was not saved. You can still reach the business directly: Call or Email".
A spaces-only enquiry is refused the same way; nothing is stored.
During an outage the form says "Something went wrong on our side. Please try again. Your enquiry was not saved. You can still reach the business directly: Call or Email". Typed text is kept. Retry stores one enquiry. Reloading the card during the outage shows the generic page "Something went wrong!" rather than "card not found".

## Defects

- **UNI-4176 receipt checks:** fixed as I see it. `/cards/thanks` thanks the buyer only for a 201 or 202 whose JSON says `received: true`. The earlier 200 HTML and empty 201 failures no longer thank. A normal send, including 202 when only the alert email fails, still works.
- **UNI-4177 card management page:** fixed as I see it. Owner save shows "Saved." A bad phone is refused on screen. An outage offers Try again and does not call the link invalid. Staff save during an outage keeps the typed name. An unset staff card is not shown. A staff member cannot change the business.
- **UNI-4191 confirmation off screen:** fixed as I see it for the four J2 forms at all three sizes. After send, the confirmation was fully in the viewport without scrolling.

## Cells still FAIL

J6 unexpected and J7 unexpected remain FAIL on all three devices (UNI-4178). I judged them myself.

- `J6-founder-desktop-unexpected`, `J6-founder-tablet-unexpected`, `J6-founder-phone-unexpected`: the sign-in page says "Failed to fetch". That is not plain words.
- `J7-client-desktop-unexpected`, `J7-client-tablet-unexpected`, `J7-client-phone-unexpected`: the browser call to the local auth stand-in was blocked. The page still said a sign-in link is on its way.

## Cells left out

None of the 66 runnable cells was left out. Persistence cells, J6 happy, J7 happy and J8 stay blocked in the matrix (no persistence hop, no test founder, no test client, no Stripe test keys). Those blocked cells are not PASS.

## Challenged cells

- `J2-visitor-desktop-unexpected`, `J2-visitor-tablet-unexpected`, `J2-visitor-phone-unexpected`: the picture shows the outage sentence, and the visible "Your question" box is empty. That contradicts keeping what was typed.
- `J5-staff-desktop-invalid`, `J5-staff-tablet-invalid`, `J5-staff-phone-invalid`: the picture shows "Please check staff name." It shows none of "cannot change the business" or "a card not set up is not shown".
- `J6-founder-desktop-unexpected`, `J6-founder-tablet-unexpected`, `J6-founder-phone-unexpected`: the picture shows "Failed to fetch". That contradicts "the page says so in plain words".
- `J7-client-desktop-unexpected`, `J7-client-tablet-unexpected`, `J7-client-phone-unexpected`: the picture shows "a sign-in link is on its way" after a failed send. That contradicts "the page does not say it is on its way".

Other Claude pictures show a visible outcome of their cell. One picture cannot show a whole journey, so a picture that shows one required outcome and omits another step was not challenged on that ground alone.

Grounded 21/12/2026: 66 cells re-run on commit 39f7e5171d5fd0b67386de9d0f90f7e4eaa5b456; 60 PASS, 6 FAIL — audit/2026-12-21/cursor-runs.json
Waterline: audited
