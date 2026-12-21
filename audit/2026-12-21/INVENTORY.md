# Inventory: Unite-Group, apps/web (21/12/2026)

Counted from the source at `10356afb7` (the later fixes add no page or route): 104 pages, 328 API routes (32 scheduled, 9 with "webhook" in
the path). The full list of pages, routes, forms, roles and integrations is
`docs/journeys/inventory.json` in PR #1521 and is not repeated here.

## Roles in this matrix

| Role | Who | Local status |
|---|---|---|
| visitor | not signed in | runnable |
| buyer | has paid for a card; holds the Stripe order reference | details form runnable with a made-up order; paying is blocked (Stripe test keys) |
| owner | Business Pack owner, private `/cards/manage` link | runnable with a made-up account |
| staff | staff member, private `/cards/manage` link from the owner | runnable with a made-up account |
| founder | the one CRM user | refused sign-in runnable; signed in is blocked (no test database) |
| client | portal client, emailed sign-in link | refused sign-in runnable; signed in is blocked |

## Forms and APIs under test

| Form | API | Stored in |
|---|---|---|
| `/get-a-website`, `/contact`, `/grow`, `/cards/order`, `/video/ten-clips` | `/api/leads` | `crm_leads` |
| `/c/<slug>` enquiry | card enquiry route | `card_enquiries` |
| `/cards/thanks` | `/api/cards/intake` | `card_order_intakes` |
| `/cards/manage` | card management route | `card_business_accounts`, `card_staff_cards` |

`/bots` also posts to `/api/leads`. Claude's spec covers its details form; it has no matrix cell.

## Outside services

| Service | Local status |
|---|---|
| Database and sign-in (Supabase) | stand-in on this Mac; not the real schema or access rules |
| Stripe | no test keys; no charge possible |
| Email | no key; nothing sent, and the stored row records the alert as failed |
| Google sign-in | blocked in the browser |

## Not in this run

The signed-in CRM and portal, the scheduled jobs, the webhooks, `apps/workspace`, `apps/spec-board`
and the other packages. They have no cells here, so nothing in this report says they work.
