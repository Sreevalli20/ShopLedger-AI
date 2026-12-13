# AGENTS.md — ShopLedger AI

## Project purpose

ShopLedger AI is a financial operations platform for Indian kirana and wholesale shops. It combines POS billing, inventory, customer khata credit, GST invoicing, reconciliation, and planned AI-assisted insights.

## Development rules

1. **Financial correctness first.** Never introduce changes that can corrupt balances, stock, or tax totals. Use `lib/money.js` for monetary parsing/rounding.
2. **Server-side authority.** The frontend must never be the source of truth for prices, tax, discounts, or balances.
3. **No silent historical changes.** Existing financial records must not be rewritten without an explicit migration and reconciliation procedure.
4. **Tests before fixes.** Add or update regression tests before changing financial behavior.
5. **No secrets in code.** API keys and credentials must come from environment variables or a secure secret store.
6. **Preserve demo safety.** Do not expose real customer data in public demos or commits.
7. **Small milestones.** Work in independently testable phases and update `docs/PROGRESS.md` after each milestone.

## Commands

```bash
npm install   # install dependencies
npm start     # run the development server
npm test      # run automated tests
```

## Key files

- `server.js` — Express entry point.
- `lib/store.js` — persistence and transaction wrapper.
- `lib/money.js` — paise-safe monetary helpers.
- `lib/pricing.js` — authoritative order pricing.
- `lib/invoice.js` — invoice rendering; must stay consistent with `pricing.js`.
- `lib/ledger.js` — customer khata balances and settlements.
- `lib/inventory.js` — stock checks, reservation, release, and adjustments.
- `lib/orders.js` — order lifecycle and listing.
- `routes/` — API endpoints.
- `public/` — frontend UI.
- `tests/` — regression and integration tests.

## Current architectural direction

- Keep the existing vanilla frontend for now; improve incrementally.
- Move persistence from `data/db.json` to SQLite (preferred) with migrations.
- Add authentication and role-based access before any public deployment.
- Add OpenAI integration server-side only, with a clearly labelled demo mode when credentials are unavailable.

## Evidence and honesty

- Do not claim OpenAI Codex usage unless it is independently verified.
- Do not fabricate test results, screenshots, or commit history.
- Document what was actually run, what failed, and what remains unverified.
