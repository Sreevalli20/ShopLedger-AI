# ShopLedger AI — Architecture Overview

## Current architecture

ShopLedger AI is a monolithic Node.js/Express application serving a vanilla HTML/CSS/JavaScript single-page frontend and JSON API endpoints.

```text
Browser (public/)
    │
    ▼
Express server (server.js)
    │
    ├── routes/products.js   Product catalog and coupons
    ├── routes/orders.js     Order creation, listing, cancellation
    ├── routes/customers.js  Khata balances and settlements
    └── routes/reports.js    Dashboard, reconciliation, pricing preview
    │
    ▼
Domain libraries (lib/)
    ├── money.js      Paise-safe monetary helpers
    ├── pricing.js    Authoritative order totals
    ├── tax.js        HSN → GST slab resolution
    ├── coupons.js    Coupon validation and discount rules
    ├── inventory.js  Stock checks, reservation, release
    ├── ledger.js     Customer credit balances and settlements
    ├── orders.js     Order lifecycle and filtering
    ├── invoice.js    Printable invoice rendering
    ├── reports.js    Dashboard and reconciliation aggregation
    ├── dates.js      Indian date parsing and sorting
    └── store.js      JSON persistence and transaction wrapper
    │
    ▼
data/db.json (current persistence; migration planned)
```

## Financial correctness principles

- Monetary values are parsed and rounded through `lib/money.js` using integer paise.
- Order pricing is computed once by `lib/pricing.js`; invoices must use the same engine.
- Inventory mutations and ledger updates happen inside `store.transaction()`.
- Settlement submissions support idempotency keys to prevent duplicates.

## Planned architecture

- Replace `data/db.json` with SQLite (preferred for local deployment) or PostgreSQL if multi-user/cloud deployment is required.
- Add schema migrations, indexes, and transactional integrity at the database layer.
- Add authentication (session or token-based) and role-based access control.
- Add server-side OpenAI integration with environment-variable credentials and a demo fallback.
- Add structured logging, rate limiting, security headers, and audit trails.

## Known limitations

- JSON persistence is not safe for concurrent multi-user writes.
- No authentication or authorization exists yet.
- Existing seed data may contain historical inconsistencies requiring reconciliation.
- No AI integration exists yet.
