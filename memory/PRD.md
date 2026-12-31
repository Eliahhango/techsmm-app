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
- P0: Add TECHSMM_API_KEY + SNIPPE keys; register Snippe webhook URL `<deployed>/api/webhooks/snippe`
- P1: Rate limits trusting X-Forwarded-For / in-memory; `/api/v2` non-object JSON 500; 44px chip touch targets; Switch accessibility state; app UI translations for chosen language (+ Swahili); toast overlapping header
- P2: Admin panel (approve deposits, reply tickets), mass order, 2FA, split server.py
