# TechSMM Mobile — PRD

## Original problem statement
Build a complete premium mobile app for TechSMM (https://techsmm.vercel.app/, repo github.com/Eliahhango/Techsmm): SMM service discovery, ordering, order tracking, wallet + Snippe mobile-money deposits, transactions, notifications, support tickets, profile, reseller/API, settings, all app states. Preserve brand, business logic; no mock data; light mode, premium minimal design; 5 tabs Home/Services/Orders/Wallet/Profile.

## User choices
- Rebuild the TechSMM backend here (FastAPI + MongoDB port of the repo's Express server)
- Catalogue & fulfilment from user's own SMM provider (TECHSMM_API_KEY / TECHSMM_API_URL) — keys not yet provided
- Real Snippe payments (SNIPPE_API_KEY, SNIPPE_WEBHOOK_SECRET) — keys not yet provided
- Emergent managed email for verification and password-reset codes

## Architecture
- Backend `/app/backend/server.py`: auth (JWT + token_version), email codes (emailer.py + email_guard.py), provider proxy with 6h catalogue cache, pricing = provider USD × USD→TZS rate × markup(3) × reseller multiplier, atomic wallet debit + refunds (cancel/partial), background order status sync every 60s, Snippe deposits (create, webhook HMAC verify, status poll), notifications, tickets, child panels, API key, reseller `/api/v2`.
- Frontend Expo Router: splash, onboarding, auth (sign-in/up, forgot, reset, verify), (tabs) home/services/orders/wallet/profile, service/[id], order-success, order/[id], add-funds, deposit/[id], notifications, support (list/new/[id]), reseller (index/new-panel), settings, account/email, account/password, legal. Brand lime #D5F74C + near-black #0C0D0E, Geist font.

## Implemented (2026-12-31)
- All screens above wired to real backend; tested by testing agent (21/21 backend tests, all frontend flows pass).
- Fixed: deep-link reload sign-out bug; overlapping API-key sheets.

## Backlog
- P0: TECHSMM_API_KEY added 2026-12-31 — live catalogue (5,553 services) working. Still need SNIPPE_API_KEY + SNIPPE_WEBHOOK_SECRET; register Snippe webhook URL `<deployed>/api/webhooks/snippe`. Provider account balance is low (~$0.15) — top up the provider panel so orders can be fulfilled.
- Done 2026-12-31 (iteration 2): Swahili (auto-translating Txt/Field via src/i18n.tsx), Owner admin (/admin, demo@techsmm.app via ADMIN_EMAIL default), referrals (TSH 1,000 to inviter on friend's first approved deposit). Fixed: language kept at sign-up, admin thread labels, non-admin /admin redirect.
- Open from iteration 2: open-ticket count vs list mismatch, 44px onboarding taps, a few English strings in Swahili mode, referral code uniqueness index, admin "today" uses UTC
- P1: Rate limits trusting X-Forwarded-For / in-memory; `/api/v2` non-object JSON 500; 44px chip touch targets; Switch accessibility state; app UI translations for chosen language (+ Swahili); toast overlapping header
- P2: Admin panel (approve deposits, reply tickets), mass order, 2FA, split server.py

## Iteration 3 (2026-12-31)
- Done: branded receipt emails (order Completed, deposit Approved; Settings toggle), favourite services (star + Home section), admin open-ticket count = list, Tanzania-time daily sales, more Swahili. Fixed: favourite must exist + atomic 50 cap, prefs defaults merged, background email tasks kept referenced.
- Decision: user asked for a Go backend; Emergent only supports FastAPI + MongoDB for Expo apps, so backend stays Python.
- Open: today's deposits grouped by creation not approval date, admin ticket list capped at 100, price display rounding (per-1,000 vs total), Swahili "Order #" prefix + ticket category chips, star a11y state on web, receipt footer brand name, Snippe keys still missing.

## Iteration 4 (2026-12-31)
- Done: deposits by approval day, full open-ticket list, 2-decimal per-1,000 price, Swahili for ticket topics/order labels/units/price lines/notification titles, Reorder (cards + order detail, prefilled link & quantity), 44px small buttons & onboarding pills, real network logos (M-Pesa, Airtel, Yas SVG; Halotel PNG) on Add Funds.
- Fixed after test: quantity field clears properly, services header translates, +/- buttons 44px.
- Open: Swahili for insufficient-balance banner/form errors/notification bodies/admin weekdays/"e.g. 128"; Halotel logo small; backfill approved_at for old deposits; admin ticket username N+1 lookups; Snippe keys missing.
