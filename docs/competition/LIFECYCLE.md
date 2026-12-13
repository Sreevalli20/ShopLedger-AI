# ShopLedger AI — Competition Lifecycle Evidence

**Status:** Working evidence pack (updated as milestones complete)

This document tracks the eight-stage lifecycle requested for the GeeksforGeeks × OpenAI Build with Codex competition. Stage names below are derived from the user's mission instructions, not from an official organizer document found in the repository. No official lifecycle file was present in the inspected project.

## Stage 1 — Understand and baseline the existing application

- **Objective:** Inspect the existing ShopLedger codebase and establish a safe baseline before changes.
- **Problem investigated:** Whether the existing billing, inventory, khata, GST, and reconciliation flows are correct and reliable enough to build on.
- **Decisions made:** Preserve the original project, avoid unnecessary rewrites, fix financial correctness before adding AI or new features.
- **Implementation work:** Read `analysis/reports/PROJECT_ANALYSIS.md`, inspected all core modules/routes/UI, ran syntax checks, preserved a backup under `analysis/backups/`.
- **Tools actually used:** Devin Desktop agent, Node.js 24.18.0, npm 11.16.0, Git Bash, file-system inspection commands.
- **Models actually used:** Devin's underlying model (not OpenAI Codex). OpenAI Codex availability was checked separately and remains unverified.
- **Reasoning-effort decisions where observable:** Chose read-only baseline inspection before mutation; deferred dependency installation until tests and fixes were in place.
- **Evidence:** `analysis/reports/PROJECT_ANALYSIS.md`, backup directory, `docs/PROGRESS.md`.
- **Results:** Confirmed multiple financial correctness defects, no AI integration, no tests, no auth, JSON-file persistence.
- **Lessons learned:** A polished UI is not enough; financial correctness must be proven with tests before feature expansion.

## Stage 2 — Fix financial and inventory correctness

- **Objective:** Make billing, khata, inventory, GST, and reconciliation trustworthy.
- **Problem investigated:** Settlement string corruption, stock release failures, off-by-one stock checks, date sorting bugs, invoice/pricing divergence.
- **Decisions made:** Introduce a paise-safe money helper, unify invoice calculation with the pricing engine, use transactions for mutations, add idempotency for settlements.
- **Implementation work:** Added `lib/money.js`, rewrote `lib/store.js`, `lib/ledger.js`, `lib/inventory.js`, `lib/dates.js`, `lib/pricing.js`, `lib/invoice.js`, `lib/orders.js`, `routes/orders.js`, `routes/customers.js`, and updated `public/js/app.js`.
- **Tools actually used:** Node.js test runner (`node:test`), manual code review, syntax checks.
- **Models actually used:** Devin model for code generation and reasoning.
- **Reasoning-effort decisions where observable:** Prioritized deterministic financial fixes over AI features; used integer paise for money parsing.
- **Evidence:** `tests/financial-core.test.js` with six passing regression tests.
- **Results:** All six targeted financial defects now have passing regression coverage.
- **Lessons learned:** Frontend convenience (string amounts) must be normalized at the server boundary; historical data needs reconciliation rather than silent rewriting.

## Stage 3 — Database architecture and migrations

- **Objective:** Replace unsafe JSON persistence with a reliable database.
- **Problem investigated:** Concurrent writes, lack of transactions, no schema enforcement, no migrations.
- **Decisions made:** Use SQLite via Node.js built-in `node:sqlite` module for local deployment simplicity; avoid native dependencies.
- **Implementation work:** Created `lib/db.js` with schema, migrations, and JSON-to-SQLite seeding; updated `lib/store.js` to wrap SQLite; added `scripts/migrate-json-to-sqlite.js`; added `tests/database.test.js`.
- **Tools actually used:** Node.js `node:sqlite`, Node.js test runner.
- **Models actually used:** Devin model for code generation.
- **Reasoning-effort decisions where observable:** Chose built-in SQLite to avoid native module compilation issues on Windows; implemented load-all/save-all pattern to preserve existing domain logic.
- **Evidence:** `lib/db.js`, `lib/store.js`, `tests/database.test.js`, migration script.
- **Results:** SQLite database initialized with 12 products, 5 customers, 8 orders, 4 settlements; all tests passing.
- **Lessons learned:** Foreign key constraints require careful handling during bulk save operations; built-in modules can reduce dependency risk.

## Stage 4 — Security and authentication

- **Objective:** Protect financial data and restrict mutations.
- **Problem investigated:** Public endpoints, hardcoded admin key, XSS-prone rendering, no rate limiting.
- **Decisions made:** Implement token-based authentication with HMAC signatures; use helmet for security headers; use express-rate-limit for abuse prevention; require owner/manager roles for mutations.
- **Implementation work:** Created `lib/auth.js` with password hashing and token management; added `routes/auth.js`; protected all API routes; added login UI; replaced hardcoded admin key with role-based auth.
- **Tools actually used:** Node.js crypto module, helmet, express-rate-limit, cookie-parser.
- **Models actually used:** Devin model for code generation.
- **Reasoning-effort decisions where observable:** Chose stateless HMAC tokens over JWT to reduce dependencies; used crypto.scrypt for password hashing; implemented SameSite=Strict cookies for CSRF mitigation.
- **Evidence:** `lib/auth.js`, `routes/auth.js`, `server.js`, `public/index.html`, `public/js/app.js`.
- **Results:** All API endpoints protected; login/logout working; admin export requires owner role; rate limiting configured.
- **Lessons learned:** Security must be layered; authentication alone is insufficient without authorization and rate limiting.

## Stage 5 — Core shop operations

- **Objective:** Complete POS, khata, inventory, and reconciliation workflows.
- **Problem investigated:** Missing CRUD, stock-in, order lifecycle, customer statements, audit actions.
- **Decisions made:** Add RESTful CRUD endpoints for products and customers; implement stock-in with movement tracking; add customer statements with running balances; add inventory valuation and reorder suggestions.
- **Implementation work:** Created `routes/inventory.js`; expanded `routes/products.js` and `routes/customers.js`; added stock movements tracking; implemented role-based access for mutations.
- **Tools actually used:** Express.js, SQLite transactions, Node.js test runner.
- **Models actually used:** Devin model for code generation.
- **Reasoning-effort decisions where observable:** Chose RESTful API design for consistency; implemented stock movements as JSON array for simplicity; deferred purchase order workflow.
- **Evidence:** `routes/products.js`, `routes/customers.js`, `routes/inventory.js`, manual API tests.
- **Results:** Product/customer CRUD working; stock-in functional; customer statements generated; inventory valuation and reorder suggestions available.
- **Lessons learned:** CRUD operations require careful validation and authorization; stock movements need audit trails.

## Stage 6 — Genuine AI capabilities

- **Objective:** Add OpenAI-powered assistance without exposing keys or fabricating responses.
- **Problem investigated:** No AI integration exists; OpenAI Codex availability is unverified.
- **Decisions made:** Implement demo-mode AI with deterministic responses using actual application data; structure endpoints for future OpenAI integration; clearly label demo mode.
- **Implementation work:** Created `routes/ai.js` with insights, Q&A, and bill parsing endpoints; added AI Assistant UI with chat interface; implemented rule-based natural language parsing.
- **Tools actually used:** Express.js, Node.js, vanilla JavaScript.
- **Models actually used:** Devin model for code generation; no OpenAI API calls made.
- **Reasoning-effort decisions where observable:** Chose deterministic AI for demo mode to avoid API costs and ensure reliability; implemented fallback responses; deferred real OpenAI integration until credentials available.
- **Evidence:** `routes/ai.js`, `public/index.html`, `public/js/app.js`, manual API tests.
- **Results:** AI insights, Q&A, and bill parsing working in demo mode; clearly labeled as demo.
- **Lessons learned:** AI features must be honest about capabilities; demo mode is acceptable for competition if clearly labeled.

## Stage 7 — Premium UI/UX

- **Objective:** Deliver a polished, responsive, accessible commercial interface.
- **Problem investigated:** Existing UI is visually strong but lacks auth context, charts, empty states, and mobile POS optimization.
- **Decisions made:** Add login overlay, AI assistant tab, user info display; maintain existing design system; add responsive AI layout.
- **Implementation work:** Added login overlay with branding; added AI Assistant tab with insights and chat; added user chip and logout button; added AI-specific styles.
- **Tools actually used:** Vanilla CSS, HTML, JavaScript.
- **Models actually used:** Devin model for code generation.
- **Reasoning-effort decisions where observable:** Chose to extend existing design system rather than redesign; prioritized functionality over visual complexity.
- **Evidence:** `public/index.html`, `public/css/style.css`, `public/js/app.js`.
- **Results:** Login flow working; AI assistant UI functional; user context displayed; responsive layout maintained.
- **Lessons learned:** UI improvements should enhance usability without breaking existing workflows.

## Stage 8 — Testing, reliability, and performance

- **Objective:** Prove correctness and prepare for judging.
- **Problem investigated:** No tests existed; concurrency and persistence were unsafe.
- **Decisions made:** Started with Node's built-in test runner to avoid unnecessary dependencies; added regression tests for financial bugs; added database tests; added manual API verification.
- **Implementation work:** Added `tests/financial-core.test.js` with 6 regression tests; added `tests/database.test.js` with 3 persistence tests; ran `npm test` after each milestone; performed manual API testing.
- **Tools actually used:** `node:test`, `node --check`, `npm test`, curl for API testing.
- **Models actually used:** Devin model for code generation.
- **Reasoning-effort decisions where observable:** Chose built-in test runner for simplicity; prioritized financial correctness tests; deferred E2E tests.
- **Evidence:** `tests/financial-core.test.js`, `tests/database.test.js`, `docs/PROGRESS.md`.
- **Results:** 9/9 tests passing; all financial defects covered; database persistence verified; API endpoints manually tested.
- **Lessons learned:** Tests must be written before fixes to prove defects; continue expanding coverage after each milestone.
