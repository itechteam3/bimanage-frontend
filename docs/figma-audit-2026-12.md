# Figma audit, December 2026 (26 Nov Figma vs the app)

Source: the 26 Nov Figma renders and text outline (local cache, no Figma API calls), compared with the app on `main` (mock data screenshots at 390 and 1440, plus the source).

Status: **matches** (same structure, copy and states), **minor gap** (small copy, layout or state difference), **major gap** (screen differs a lot or is broken), **not built**.

Accepted differences, not counted as gaps: naira instead of "$"; "the BiManage team" instead of Figma's "Buy 13" / BiTechTeam wording (BiTechTeam Limited only as the parent company in the footer); no tax line (flat delivery fee); no variants (sizes are display text); custom domains are Premium only; features the backend does not have; Figma placeholder sample data; documented admin-only differences; six-area navigation, getting-started checklist, Ctrl+K, What's new, FELI sources on answers, service request statuses and the admin queue (CEO reviews). Motion frames were compared as still images; the animation itself is not audited.

## Summary

| Status | Screens |
|---|---|
| Matches | 73 |
| Minor gap | 35 |
| Major gap | 2 |
| Not built | 2 |
| Duplicate frames (audited once under another section) | 17 |

## Onboarding

| Frame | Route | Status | Notes |
|---|---|---|---|
| 02.06A Startup onboarding / 30-day free trial | /onboarding | matches | Alternate variant; the app uses 02.06B (agreed). |
| 02.06B Startup onboarding / Paid 30-day package | /onboarding | matches | App adds a terms checkbox. |
| Choose selling channels | /onboarding/channels | matches | |
| Retail and wholesale explained | /onboarding/channels/explained | matches | |
| Both channels, one business | /onboarding/channels/both | matches | |

## Account & Settings (older 4217 frames, replaced by Selling Channel Setup)

| Frame | Route | Status | Notes |
|---|---|---|---|
| Manage selling channels | /settings/channels | minor gap | Figma toggles then "Review channel changes"; app follows the newer one-channel-at-a-time design. |
| Confirm selling channel changes | /settings/channels/:channel/deactivate | minor gap | Same impact, one channel at a time. |
| Channel change result and errors | activate / deactivate error | minor gap | Error does not say the previous settings are still active and nothing changed. |
| Selling channels updated | /settings/channels/done | matches | App's next step (inventory or wholesale prices) instead of "Go to business dashboard". |

## Selling Channel Setup & Deactivation

| Frame | Route | Status | Notes |
|---|---|---|---|
| Business selling channels | /settings/channels | matches | Breadcrumb wording differs slightly. |
| Activate or expand a channel | /settings/channels/:channel/activate | matches | |
| Activation complete | /settings/channels/done | matches | |
| Review channel deactivation | /settings/channels/:channel/deactivate | matches | |
| Deactivation blocked | same, blocked case | matches | Live counts of open orders, payments, disputes. |
| Confirm safe deactivation | same, clear case | matches | |

## Selling Channel Reactivation

| Frame | Route | Status | Notes |
|---|---|---|---|
| Reactivate a selling channel | /settings/channels/:channel/activate | matches | |
| Reactivation complete | /settings/channels/done | matches | |

## Inventory Channel & Feedback Motion

| Frame | Route | Status | Notes |
|---|---|---|---|
| 8 channel frames (same as Setup & Reactivation) | /settings/channels/* | matches | Still images match. |
| Inventory / Loading & sync error | /inventory | minor gap | A failed refresh replaced the page with an error; Figma keeps the last saved stock with "Retry syncing". |

## Shared Inventory Core Flow

| Frame | Route | Status | Notes |
|---|---|---|---|
| Shared inventory overview | /inventory/products | minor gap | "1 item need restocking" grammar; no "Inventory & channel rules" side panel. |
| Product details / Both channels | /inventory/products/:id | minor gap | On hand / Reserved / Available only in a field hint, not a visible breakdown. |
| Add or edit product / Dual pricing | /inventory/products/new, /:id | matches | |
| Channel availability & selling rules | /inventory/products/:id | matches | |
| Stock adjustment & synchronisation | /inventory/products/:id/adjust | matches | |
| Review & confirm inventory changes | /adjust, review step | matches | |
| Inventory update successful | /adjust, done step | matches | |
| Inventory movement & audit history | /inventory/products/:id/history | matches | |

## Shared Inventory Empty & Error States

| Frame | Route | Status | Notes |
|---|---|---|---|
| Inventory / No products yet | /inventory, no products | minor gap | App keeps the quicker inline "add first product" form; no zero tiles. |
| Inventory / Loading & sync error | /adjust, sync step | matches | |
| Inventory / Stock conflict | /adjust, conflict step | matches | |
| Inventory / Validation issues | /inventory/products/new, /:id | minor gap | Product form had inline errors only, no "Please correct these fields" summary. |

## Channel Dashboards (BiManage Motion Preview has the same 8 frames)

| Frame | Route | Status | Notes |
|---|---|---|---|
| 03.05 Combined business dashboard | /dashboard, All channels | matches | |
| 03.03 Retail dashboard | /dashboard, Retail | minor gap | No store conversion / visits, awaiting fulfilment or returns (no backend data). |
| 03.04 Wholesale dashboard | /dashboard, Wholesale | minor gap | No approvals, repeat buyers, quotes, overdue invoices. |
| 03.06 Dashboard view & filters | /dashboard | minor gap | No contribution % tiles (split shown in the hero line). |
| 03.07 Wholesale view selected | /dashboard, Wholesale | matches | |
| 03.08 No activity | /dashboard, empty | matches | |
| 03.09 Refresh failed | /dashboard, error | minor gap | App replaces the page with one alert; Figma keeps tiles with "—", active channels and "Data status: Offline". |
| 03.10 Loading | /dashboard, loading | matches | Skeletons. |

## Online Store (Channel-aware Storefront has the same 9 channel frames)

| Frame | Route | Status | Notes |
|---|---|---|---|
| Desktop app shell, mobile header, mobile bottom nav | layout | matches | Six-area nav accepted. |
| Create storefront | /store/create | matches | |
| Launch checklist | /store | matches | |
| Catalogue management | /store/products | minor gap | No drafts count, no restock alert, lead copy differs, no Duplicate action. |
| Add & edit product | /store/products/new, /:id/edit | matches | |
| Bulk product upload | /store/products/bulk | minor gap | Fixed template, no column mapping; backend allows 50 rows (Figma says 20). |
| Inventory synchronization | /store/products/sync | minor gap | Out-of-stock items can be selected; Figma marks them unavailable. |
| Product detail | /store/products/:id | minor gap | Detail list instead of KPI tiles; no Duplicate action. |
| Template selection | /store/templates | matches | |
| Store domain settings | /store/domain | matches | Premium only. |
| Analytics and sales | /store/analytics | matches | |
| Store channel setup | /store/channels | minor gap | Choice cards use the onboarding style (no radio circle, plain tag). |
| Retail storefront settings | /store/channels/retail | matches | Customer accounts, pickup, shipping profile not in backend. |
| Wholesale storefront settings | /store/channels/wholesale | minor gap | Same choice card styling. |
| Product channel visibility | /store/products/channels | major gap | Desktop table headers shift one column ("PROD UCT"); search icon overlaps the placeholder at 1440. |
| Channel-specific product details | /store/products/:id/channels | matches | |
| Publishing and confirmation | /store/wholesale/publish | minor gap | No "Storefront addresses" block; retail published from /store. |
| Wholesale cart and checkout | /s/:slug/wholesale/checkout | matches | |
| Channel-aware storefront | /s/:slug, /s/:slug/wholesale | minor gap | Signed-in approved buyer still sees the "Apply..." applicant message. |
| Empty and error states | several | minor gap | No merchant-side "Nothing is published in this channel" state. |

## BiSupplyNet Expansion

| Frame | Route | Status | Notes |
|---|---|---|---|
| Retailer replenishment | /bisupplynet/suppliers | matches | |
| Wholesaler procurement | /bisupplynet/checkout/:productId | matches | |
| Receive and allocate stock | /bisupplynet/orders/:id/receive | matches | |
| Supplier product publishing | /bisupplynet/sell/listings | matches | |
| Supplier workspace | /bisupplynet/sell/earnings | minor gap | Built (KPIs, activity, supplier funds); copy says "wholesaler"/"orders and earnings" where Figma says "Supplier workspace". No tour. |
| Supplier onboarding | /bisupplynet/sell/apply | minor gap | Built with more fields and a live score panel; copy says "wholesaler" where Figma says "supplier"; no "Verification guide" button. No tour. |

## Business Launch Hub (Figma "Buy 13"; the app says "the BiManage team")

| Frame | Route | Status | Notes |
|---|---|---|---|
| Business Launch Hub | /start-a-business | matches | |
| Business Setup Assistance Request | /start-a-business/setup | matches | |
| Request Submitted | /services/requests/:id/submitted | matches | |

## CAC Registration Assistance

| Frame | Route | Status | Notes |
|---|---|---|---|
| CAC Registration Assistance | /start-a-business/cac | minor gap | Third card is "Incorporated trustees" (backend list) where Figma has "Registration changes". |
| CAC Registration Request Form | /start-a-business/cac/request | matches | |
| CAC Request Submitted | /services/requests/:id/submitted | matches | |
| CAC Request Tracking | /services/requests/:id | matches | |

## Custom Domain Assistance

| Frame | Route | Status | Notes |
|---|---|---|---|
| Custom Domain Assistance | /start-a-business/domain | matches | |
| Custom Domain Request Form | /start-a-business/domain/request | matches | |
| Domain Request Submitted | /services/requests/:id/submitted | matches | |
| Domain Request Tracking | /services/requests/:id | matches | |

## Future Features

| Frame | Route | Status | Notes |
|---|---|---|---|
| Future features | none | not built | Static coming-soon hub. |
| International Manufacturer Hub | none | not built | Static coming-soon page. |
| Social Media Automation | /social | major gap | App still has the older scheduling preview; Figma is a coming-soon page with three illustrative cards. |

## FELI AI Integration Designs

| Frame | Route | Status | Notes |
|---|---|---|---|
| Business pulse insights | /feli | matches | |
| Data access and permissions | /feli/data-access | matches | |
| Inventory recommendation | /feli | matches | |
| Sales performance insights | /feli | matches | |
| Action confirmation and audit | /feli/review, /feli/history | matches | Purchase-order drafts are not a FELI action (agreed: invoices and tasks). |
| Uncertainty and human handoff | /feli | matches | |

## FELI Typing Motion

| Frame | Route | Status | Notes |
|---|---|---|---|
| FELI Assistant | /feli | matches | |
| FELI Assistant, Typing | /feli | minor gap | Spinner instead of three animated dots. |
| FELI typing indicator | /feli | minor gap | Same. |

## Messaging & Support Expansion

| Frame | Route | Status | Notes |
|---|---|---|---|
| Conversation filters and search | /messages | minor gap | No intro card ("Keep every business conversation in context."). |
| Message attachments and file safety | /messages/:id | matches | |
| Help centre article and guided support | /support/help | minor gap | Title "Help centre" vs "Guided help articles" with subtitle. |
| Notification delivery and quiet hours | /notifications/preferences | matches | |
| Support ticket priority and escalation | /support, /support/tickets/new | minor gap | Ticket form is its own page, not on the support home. |
| Support ticket resolution and rating | /support/tickets/:id | matches | |

## Notification Preferences Motion

| Frame | Route | Status | Notes |
|---|---|---|---|
| Notification preferences | /notifications/preferences | minor gap | Checkbox table instead of toggle cards. |
| Notification preferences, Email paused | /notifications/preferences | minor gap | No toggle animation. |

## Authentication, Loading & Payment Motion

| Frame | Route | Status | Notes |
|---|---|---|---|
| Sign in, Motion start | /login | minor gap | Form matches; left panel uses static sample cards, copy has an em dash. |
| Sign in, Artwork floating | /login | minor gap | No float animation. |
| Loading / Submitting | /forgot-password | matches | |
| Reset request failed | /forgot-password | matches | |
| Payment processing | /onboarding/payment, /subscription/payment | minor gap | Copy has an em dash. |
| Payment successful | /onboarding/payment | minor gap | No "Your subscription, in one place" strip; em dash in copy. |
| Payment unsuccessful | /onboarding/payment, /subscription/payment | matches | |

## Guided tours

Pages without a tour: /bisupplynet/suppliers/:id, /bisupplynet/products, /bisupplynet/orders, /bisupplynet/orders/:id, /bisupplynet/orders/:id/confirm, /bisupplynet/orders/:id/dispute, /bisupplynet/disputes, /bisupplynet/disputes/:id, /bisupplynet/sell/apply, /bisupplynet/sell/application, /bisupplynet/sell/listings/new and /edit, /bisupplynet/sell/orders, /bisupplynet/sell/connections, /bisupplynet/sell/disputes, /bisupplynet/sell/earnings (supplier workspace), /more, /onboarding/checklist, /start-a-business/cac, /start-a-business/domain, /services/requests.

## Prioritised gaps

Frontend fixes (in PRs listed in each PR body):

1. Product channel visibility table headers shift and search icon overlaps (store, major).
2. Inventory: failed refresh keeps last saved stock; product form error summary; visible stock breakdown; "needs restocking" grammar.
3. Dashboard refresh failed keeps its tiles; channel change errors say nothing was changed.
4. BiSupplyNet supplier workspace and supplier onboarding copy ("supplier"); tours on the supplier workspace, supplier application, BiSupplyNet orders, /more and /onboarding/checklist.
5. Store: approved-buyer hero copy, catalogue lead and restock alert, out-of-stock items unavailable on sync, storefront addresses on publish.
6. FELI typing dots; em dashes in sign-in and payment copy; payment success strip; messages intro card; help article heading.
7. Remaining tours (other BiSupplyNet pages, CAC and domain pages, service requests).

## Needs decision

| Gap | Proposal |
|---|---|
| Social Media Automation redesign (/social) | Replace the scheduling preview with the Figma coming-soon page, keep the API-backed "Notify me". |
| Future features hub and Manufacturer Hub pages | Add static coming-soon pages under More, linked from the Launch Hub "International product sourcing" card. |
| 02.06A free startup trial | Keep 02.06B (paid package); mark 02.06A superseded. |
| Older 4217 channel toggle design | Confirm the 4370 one-channel flow is the source of truth; mark 4217 superseded. |
| Retail dashboard visits, conversion, awaiting fulfilment, returns | Backend adds awaiting-fulfilment count; keep low-stock tile until visits are tracked; drop returns. |
| Wholesale dashboard approvals, quotes, overdue invoices, repeat buyers | Backend adds overdue-invoice and repeat-buyer counts; drop quotes (no quote flow). |
| Contribution % tiles (03.06) | No change; the split is already shown. |
| Rose tile colour for low stock | Keep gold unless design adds a danger tile token. |
| CAC "Registration changes" card | Keep "Incorporated trustees"; route changes through "Not sure what you need?". |
| "Verification guide" on supplier onboarding | Add once a help article exists (content task). |
| One publish screen for both channels | Keep the split; link retail publishing from the wholesale publish page. |
| Bulk upload column mapping, 20-row batch | Keep the fixed template and the 50-row backend limit. |
| Product revenue tile on store product detail | Backend adds totalRevenue to the store product response. |
| Duplicate product action | Add later as "open new product prefilled, SKU with -COPY, draft". |
| Radio-style choice cards on store channel setup | Add a radio variant of ChoiceCard if design confirms. |
| Login artwork | Keep the decorative cards; add a gentle float later. |
| Ticket form on /support home | Keep the separate page (has priority, category, attachments). |
| Notification preferences toggle cards | Keep the accessible checkbox table. |
| FELI purchase-order drafts | Leave out (needs a backend action). |
| Motion details (channel flows, payment success) | Ask design for a short motion spec before building. |
