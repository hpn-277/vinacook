# VinaCook

VinaCook is the ordering, production and delivery app for a fresh-noodle distributor in Ho Chi Minh City. The UI is Vietnamese. See `MVP_SPEC.md` for scope.

Stack: a pnpm monorepo on Cloudflare Workers, Supabase (Postgres and Auth), and Cloudflare R2 for files.

| Path | What |
|---|---|
| `apps/web` | Next.js (App Router) via OpenNext: pages, components, server-rendered reads. |
| `apps/api` | Hono API worker: every write, auth, and `/files`. Web forms and the future mobile app both call it. |
| `apps/mobile` | Expo (React Native) app for sale, driver and factory staff. Same screens and actions as the web; talks only to the API. |
| `packages/core` | Shared domain logic, Supabase client and types, zod field schemas. |
| `supabase/` | Migrations, seed, email templates. |

All data access runs on the server with the Supabase secret key, after a role check. The office area (/admin and its API) checks capabilities from one table, `packages/core/src/permissions.ts`: `requireCan` (`apps/web/lib/auth.ts`) for pages, `can(...)` (`apps/api/src/http.ts`) for the API, and pages hide the controls a role lacks. The single-role areas (/sale, /driver, /factory) use `requireRole` and `role(...)`. Only the admin cancels or deletes.

The web worker forwards `/api/*` and `/files/*` to the API worker over the `API` service binding, so the API is same-origin with the pages and the Supabase session cookies just work. Mobile calls the same URLs with `Authorization: Bearer <supabase access token>`.

## Mobile app (`apps/mobile`)

Expo SDK 58 + expo-router, Android-first. Sale, driver and factory staff get the same screens and actions as on the web; admins and managers keep using the web. It signs in through `POST /api/v1/auth/session` (tokens kept in the device's secure store, refreshed via `/auth/refresh`) and calls the API with the typed Hono client.

Build and run on the Android emulator (needs the Android SDK and an AVD; `ANDROID_HOME` set) with `pnpm dev` running:

```sh
pnpm mobile                 # release build, installed on the running emulator
```

The app calls `EXPO_PUBLIC_API_URL`, by default `http://10.0.2.2:3000` (the host's `pnpm dev` as seen from the emulator). Set it to the deployed web origin for a production build.

End-to-end tests use [tester.army e2e](https://e2e.tester.army) on the emulator, deterministic (no AI model):

```sh
pnpm e2e:mobile             # resets the local database, seeds orders via the API (e2e/seed.ts), runs e2e/tests/
```

## API

Hono, mounted at `/api/v1`. Routes live in `apps/api/src/routes/`, one file per area. Error bodies are `{ "error": "<Vietnamese message>" }` (400 validation and domain errors, 401, 403, 500); successful writes answer `{ "message"?: string, "redirect"?: string }`.

Clients use the typed Hono RPC client: `hc<AppType>(origin)` with `import type { AppType } from "@noodle/api"` (see `apps/web/lib/api.ts`). Web forms go through `apps/web/lib/mutations.ts`, which maps each form's fields onto its API call; `<ActionForm action="<name>">` submits one.

Uploads (delivery photo, product images) are `multipart/form-data`; everything else is JSON.

## Prerequisites

- Node.js 20 or later, pnpm (`corepack enable pnpm`)
- Docker, running

## Run locally

```sh
pnpm install
npx supabase start          # first run pulls Docker images
npx supabase db reset       # applies supabase/migrations and supabase/seed.sql
pnpm run env                # writes apps/web/.env.local and apps/api/.dev.vars from `supabase status`
pnpm dev                    # API on :8787 (wrangler), web on http://localhost:3000
pnpm seed:history           # optional: 6 weeks of past orders for demos (run right after db reset)
```

The env files hold `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`. All three are server-only.

`pnpm dev` emulates the R2 bucket locally (in `apps/api/.wrangler/`). `apps/api/src/routes/files.ts` serves it: `products/` is public, `delivery/` needs a staff login, `invoices/` (input invoices) only office staff with `production.view` and the invoice's own factory.

Checks: `pnpm typecheck`, `pnpm test` (domain unit tests), `pnpm lint`, and `pnpm smoke` (drives every web form against the running app and checks the database; resets the local database first).

## Deploy (Cloudflare Workers)

```sh
npx wrangler login
npx wrangler r2 bucket create noodle-files
# repeat for SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY, in both apps/api and apps/web
(cd apps/api && npx wrangler secret put SUPABASE_URL)
(cd apps/web && npx wrangler secret put SUPABASE_URL)
pnpm run deploy             # the API worker first, then the web worker that binds to it
```

Production gets migrations only (`npx supabase db push`, never `--include-seed`), so it starts with no staff. Create the first admin with `scripts/create-admin.sql` (steps in the file), then add other staff from `/admin/staff`.

New staff get an email with a link to choose their password, and `/forgot-password` sends a reset link. Before going live, set these in the Supabase Dashboard:

- **Authentication → URL Configuration → Site URL**: the app's domain. Email links point there.
- **Authentication → Email Templates**: paste `supabase/templates/invite.html` into "Invite user" and `supabase/templates/recovery.html` into "Reset password", with the subjects from `supabase/config.toml`.
- **Authentication → SMTP**: a real SMTP provider. Supabase's built-in sender only delivers to your own team's addresses, a few emails per hour.

Locally the emails land in Mailpit at http://127.0.0.1:54324.

`pnpm --filter @noodle/web preview` runs the production build on the local Workers runtime with `apps/web/.dev.vars`. After changing a `wrangler.jsonc`, run `pnpm --filter <app> cf-typegen`.

### Phone sign-in and Zalo codes

Staff sign in with a phone number (or email) and password. To choose a first password or reset a forgotten one, "Lần đầu / Quên mật khẩu?" sends a 6-digit code to the Zalo account of that phone; the code signs them in and they set a password (web `/set-password`, mobile `POST /auth/password`). An admin can add staff with a phone only. Supabase Auth makes, expires and checks the code; its Send SMS hook calls `POST /api/v1/hooks/send-sms`, which sends it as Zalo ZNS template 679969 ("VinaCook OTP đăng nhập", parameter `otp`). Only active staff get a message, at most 5 per 24 hours each (`claim_otp_send`), since each costs ~400đ. A trigger copies `staff.phone` into `auth.users.phone` in E.164 (`0912…` → `84912…`, AU `04…` → `614…`), so two staff cannot share a phone.

Production setup:

1. Supabase Dashboard → Authentication → Hooks → Send SMS: HTTPS, URL `https://vinacook.net/api/v1/hooks/send-sms`, and generate its secret (`v1,whsec_…`).
2. API worker secret: `cd apps/api && npx wrangler secret put SEND_SMS_HOOK_SECRET` (the secret from step 1). `ZALO_APP_ID` and `ZALO_ZNS_TEMPLATE_ID` are vars in `apps/api/wrangler.jsonc`; `ZALO_SECRET_KEY` is already a secret.
3. Supabase Dashboard → Authentication → Sign In / Providers → Phone: enable it, with phone sign-ups off.
4. Store the OA's first token pair (Zalo API Explorer, OA access token for the Vinacook OA). The API refreshes it from then on. Zalo refresh tokens are single-use, so never insert a pair the API has already refreshed. Run this again only if the API stops sending, for example after three months without a refresh:

```sql
insert into zalo_tokens (access_token, refresh_token, expires_at) values ('<access_token>', '<refresh_token>', now() + interval '24 hours')
on conflict (id) do update set access_token = excluded.access_token, refresh_token = excluded.refresh_token, expires_at = excluded.expires_at, updated_at = now();
```

Locally nothing goes to Zalo: `pnpm run env` copies the hook secret from `supabase/config.toml` into `apps/api/.dev.vars`, and the API prints `OTP for <phone>: <code>` in the `pnpm dev` output. manager@local (`0900000000`) always gets `123456` (`[auth.sms.test_otp]`). After changing `supabase/config.toml`, restart Supabase (`npx supabase stop && npx supabase start`).

## Logins

Every staff password is `password123`.

| Email | Role | Home |
|---|---|---|
| admin@local | Admin (Quản trị), everything: orders, production, payment, staff, catalog | /admin/orders |
| manager@local | Manager (Quản lý): day orders, month overview, staff, read-only except marking orders paid | /admin/orders |
| accountant@local | Accountant (Kế toán): every order read-only, marks orders paid, driver output (/admin/drivers), sale KPIs (/admin/sales) | /admin/orders |
| sale1@local | Sale, ref `NVKD01`, 5% | /sale |
| sale2@local | Sale, ref `NVKD02`, 7% | /sale |
| factory1@local | Factory, Chu Hải | /factory |
| factory2@local | Factory, Minh Anh | /factory |
| driver1@local | Driver | /driver |
| driver2@local | Driver | /driver |

Customers do not log in. Open `/r/NVKD01` to order as a customer referred by sale1.

## Tests

```sh
npm test        # vitest: state-machine tables, the 17:00 production-date cutoff, and per-pack pricing
npm run e2e     # full lifecycle in a real browser; needs `npm run dev` running
```

`npm run e2e` resets the database first. Pass `-- --no-reset` to keep the current data. The script drives the whole flow through the UI: referral order picked by pack (Kg, Thùng, Bao), a second sale entering an order for the same phone, cancelling a spam order, closing the day (each product goes to its own factory), each factory's read-only job list, one-click receiving of the whole day (refused while the day is open), dispatch, each driver seeing only their own orders, confirming the load (all at once and one by one), the customer, sale and admin each seeing the order on the road, delivery with a proof photo stored in R2 and hidden from logged-out requests, a product image upload, failure, the manager seeing orders read-only, the admin confirming payment with an audit event, commission, and a one-tap reorder from `/orders` with a deactivated pack skipped. It checks every step against the database.

After a schema change, run `npm run gen:types` to regenerate `lib/database.types.ts`.

## Where the rules live

- `lib/domain/status.ts` holds the order and production-job state machines. Every single-row status change goes through `transition()` in `lib/transition.ts`.
- `status_transitions` and a trigger in `supabase/migrations` hold the same tables in the database, so bulk moves inside SQL functions are checked too. The e2e script asserts that the two copies match.
- Orders ship anywhere in Việt Nam or to Australia (`packages/core/src/domain/destination.ts`): country, tỉnh/thành or AU state, then quận/huyện / phường/xã or suburb, AU postcode and an optional company. HCMC orders pick a district from `DISTRICTS`, which the admin dispatches drivers by; elsewhere orders are grouped by province or state and still use the same driver steps. Phones are stored in local form (+61/+84 folded to 0); AU numbers are dialled with +61. The admin records B/L No. and port/airport of loading on the order page.
- Orders customers place themselves start **Chưa duyệt**. The sale whose ref link brought the customer reviews them on /sale (web or app); walk-in orders are reviewed by admin or manager (orders list ⋯ → Duyệt, or the order page). **Không hợp lệ** needs a reason and cancels the order; Khôi phục puts it back to Chưa duyệt. Orders a sale or admin enters are approved on entry. Gửi đơn cho xưởng (admin or manager) is refused while the day still has unreviewed orders.
- `packages/core/src/domain/pricing.ts` is the only pricing rule. Each pack has its own `product_packs.price_per_kg` (e.g. Cây 5 kg 32.000đ/kg, Bao 30/50 kg 29.000đ/kg, from VinaCook's price list); a line costs kg × that price, whatever the order size. The API prices every order with it and passes the snapshots to `place_order`, which refuses a snapshot whose pack size or price no longer matches the catalog. A factory proposes one price for all packs of a new product; the admin sets each pack's price in Sản phẩm → Sửa. Orders can be cancelled but not edited. The admin can restore a cancelled order ("Khôi phục") back to placed while its production day is today or later and not yet closed; a trigger in `supabase/migrations` refuses it otherwise.
- Customers order packs (`product_packs`, managed in `/admin/products`). `order_items.qty_kg` is generated from pack quantity × kg per pack, so production and dispatch still work in kg.
- Only the admin moves orders and jobs. Closing a day sends every `placed` order to production and creates `producing` jobs; receiving a factory marks its jobs `received`, and each order turns `ready` ("Đã nhận hàng") once all its factories are received. A factory reports its own run (its jobs of one day): NHẬN SẢN XUẤT, then ĐÃ GIAO with a required delivery photo (`factory_deliveries`). The run turns `completed` ("Hoàn tất") once it is received and has at least one input invoice or bảng kê 02 in `purchase_invoices`, the one table of input invoices (`packages/core/src/domain/production-run.ts`; `guard_job_evidence` enforces the same evidence in the database). Factories see totals per product and pack, never single orders.
- Drivers move orders themselves: `assigned` ("Chờ lên xe") to `out_for_delivery` when the goods are loaded (one UPDATE for the whole load, guarded by the trigger), then `delivered` or `failed`. Proof photos go to R2 under `delivery/` through a server action (`lib/delivery-photos.ts`).
- Payment (gạch nợ) goes only through `set_payment()` in `supabase/migrations`, called from the order list's "Đã thu" action and the order page's payment box (admin or manager). It updates `payment_status`, `paid_at` and `paid_by` and writes one `payment_events` row per changed order. A trigger refuses any other change to those columns.
- `close_production_day` and `receive_factory` in `supabase/migrations` are atomic. Goods are received per factory; an order turns ready only when every factory making something in it has delivered. Running close-day again on a closed day raises an error and creates no jobs.
