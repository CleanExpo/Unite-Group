# Journeys: Unite-Group, apps/web (21/12/2026)

Devices: desktop 1440, tablet 768, phone 390. Cell id: `<journey>-<role>-<device>-<case>`.
The wider map of 129 draft areas is `docs/journeys/` in PR #1521. This file covers the journeys a
customer, card owner or portal client starts from a public page.

| Journey | Role | happy | invalid | unexpected (outage) | persistence |
|---|---|---|---|---|---|
| J1 website enquiry, `/get-a-website` | visitor | one press or a double press stores exactly one lead with the typed values; the thanks page survives a refresh | blank name, malformed email and a name of spaces are refused in words a customer understands; nothing is stored | the page says it cannot be sure the details were saved, keeps what was typed, and works on retry | blocked |
| J2 enquiry forms on `/contact`, `/grow`, `/cards/order`, `/video/ten-clips` | visitor | each form stores one lead under its own business key and confirms it | as J1, on each form | as J1, on each form | blocked |
| J3 enquiry on a card page, `/c/<slug>` | visitor | the Call link is right; the enquiry is stored once and the reference shown is the stored row; the page does not claim the business was told | an unknown card says so (404); an empty enquiry is refused and nothing is stored | never "card not found", never "sent"; typed text kept; works on retry | blocked |
| J4 card details after payment, `/cards/thanks?session_id=` | buyer | details stored once against the paid order; a second send says they are already held | no order reference, wrong email and blank details are each refused; nothing is stored | never says the payment was not found; typed text kept; works on retry | blocked |
| J5 card management, `/cards/manage#k=` | owner | a phone change saves, the person can see that it saved, and it reaches the staff card; a new staff link works and the old one stops | a bad link says so, and pasting a good link over it in the same tab opens the account; a bad phone number is refused where the person can see it | the link is never called invalid; there is a way to try again | blocked |
| J5 card management, `/cards/manage#k=` | staff | a staff member sets up a card and it appears at `/c/<slug>` | cannot change the business; a card not set up is not shown | typed text kept; works on retry | blocked |
| J6 founder sign-in and CRM | founder | blocked (needs a test founder) | signed out, `/founder/*` goes to sign-in and `/api/contacts` hands over no data; a wrong password is refused | when sign-in cannot be reached, the page says so in plain words | blocked |
| J7 client portal, `/portal` | client | blocked (needs a test client) | signed out, goes to a sign-in page with no password box; an empty email is refused | when the sign-in link cannot be sent, the page does not say it is on its way | blocked |
| J8 card payment | buyer | blocked (Stripe test keys) | blocked | blocked | blocked |

"Words a customer understands" means no server field names, error codes or log text.

## Handoffs

Form, then its API and status code, then the row in the stand-in store (read back at
`http://127.0.0.1:54397/__rows?table=<table>`), then the words on screen. The stand-in keeps rows in
memory. It is not the real schema, its row-level security or its constraints, so the "stored" hop is
proven only for what the app sends. Email is not sent: no key is set.
Tests: `apps/web/e2e/journeys/`. The server under test starts with an allow-listed environment and listens on this machine only.

The details form on `/bots` posts to the same API. Claude's spec walks it (chat answer stood in), but it is not a matrix cell.
