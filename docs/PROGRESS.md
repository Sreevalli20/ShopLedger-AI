# ShopLedger AI — Progress Log

## Competition preparation — authentication and publication hardening (2026-12-13)

### Completed in the working tree
- Production authentication now fails closed unless `SHOPLEDGER_AUTH_SECRET` (at least 32 bytes) and `SHOPLEDGER_ADMIN_PASSWORD` (at least 16 characters) are supplied through the environment.
- Development no longer has a built-in admin password or signing secret. It uses an ephemeral random signing key when none is configured; admin login remains disabled until a password is supplied.
- Removed credential output from startup and auth initialization, removed an unused hardcoded admin key, and replaced the source/UI shop identity with a generic profile configurable through `SHOPLEDGER_SHOP_*` environment variables.
- Updated the README with Node.js requirements, install/run steps, environment configuration, test commands, local SQLite/migration behavior, and deployment limitations.
- Expanded `.gitignore` for environment files, credentials, cookies, local data, SQLite files and sidecars, customer-data/export directories, temporary/build output, retained analysis, and unreviewed screenshots.
- Added `tests/auth.test.js` and included it in `npm test`. The finance invoice test now expects generic demo shop details.

### Test-first evidence and verification
- Before the implementation change, `cmd /c node --test tests/auth.test.js` produced **7 failing tests**. The child processes captured the old module's output; test diagnostics reported only statuses/lengths and did not print the captured credential text.
- After the change, `cmd /c node --test tests/auth.test.js` passed **7/7**.
- `cmd /c npm test` passed **24 tests, 0 failed** (financial, SQLite temporary-file, invoice, and authentication coverage).
- `node --check` passed for all **28 JavaScript/CJS files** inventoried outside dependencies and local data.
- No application server or production database was started. These results do not claim a live deployment or HTTP/browser authentication verification.

### Publication status and remaining blocker
- The working tree is based on the existing local `main` branch and initial commit. `origin` points to the supplied GitHub repository, which was empty when its refs were checked.
- The current diff removes the source-level defaults and unverified shop profile from the tree. However, the pre-existing root commit still contains those older values in its committed files. A normal push would publish the old blobs through Git history even though the current tree is corrected.
- No commit or push was made for this milestone. Remove the sensitive historical blobs from the unpublished local history before publication, then re-run the full history/diff review. No remote history needs to be overwritten.

## Publication preflight — privacy and verification (2026-12-14)

- Removed the package author placeholder and its reserved `.invalid` email, anonymized an old contributor comment, and removed a phone-shaped value from a synthetic customer test fixture. The fixture now contains no contact data.
- Expanded ignore rules for environment/credential files, local AWS and SSH credential stores, browser cookie databases, SQLite rollback journals as well as WAL/SHM files, local business data, and retained screenshots/analysis. Representative `git check-ignore -v` checks confirmed these path classes are ignored.
- A pattern scan of the publishable source found no email-, phone-, or GSTIN-shaped values outside excluded local data. This pattern scan is a screening check, not proof that no possible secret exists.
- `cmd /c npm test` passed **24 tests, 0 failed**. `node --check` passed on all **7 changed JavaScript files**.
- The database integration test explicitly points `SHOPLEDGER_SQLITE_FILE` at a temporary file under the OS temp directory. No app server was started and the existing local database, customer rows, and cookie contents were not read or modified by this pass.
- Root history sanitation, final staged-file review, remote verification, and push are separate pre-publication steps and are not claimed complete in this entry.

## Initial sanitized publication — 2026-12-14

- Rewrote the single unpublished local root commit with the reviewed project tree and GitHub-provided no-reply author identity. The sanitized root commit is `288f423d01b505a4063e91c92332b2cf72ae048a`.
- Published branch `main` to the user-specified `origin` with a normal push after confirming the remote had no refs. GitHub's public API then confirmed that `main` pointed to the same commit and that the public tree contained 39 files, including `AGENTS.md`.
- The committed tree was checked for the old authentication defaults, common credential/key markers, email/phone/GSTIN-shaped values, local database/cookie paths, screenshots, analysis archives, dependencies, and environment files. No matches or sensitive paths were found by those checks. These are targeted checks, not a guarantee against every possible secret format.
- `cmd /c npm test` on the published root commit passed **24 tests, 0 failed**. `node --check` passed on all **7 changed JavaScript files**.
- The final Git worktree was clean and `main` tracked `origin/main`. No app server was started; tests used a temporary SQLite database. Existing local records and cookie contents were not read or modified.
- No live deployment, competition-specific workshop activation, public social post, or Codex activation entitlement was verified in this milestone.

## Step 2 Ticket 1 — characterization tests (2026-12-13)

### Completed work
- Re-read the project instructions, Ticket 1 calculation/invoice modules, order route, config and existing tests before changing anything.
- Added characterization coverage for mixed 5%/12% GST with SAVE10's ₹150 cap, SAVE10 below the cap, and 18% GST without a coupon.
- Captured current invoice figure keys and pricing line keys, and characterized the renderer exceptions for itemized and empty invoices.
- No application source or project data was changed.

### Tests executed
- `npm test` in PowerShell was blocked by the shell's AuthorizationManager policy before npm ran.
- `cmd /c npm test` — 14 tests passed, 0 failed. This includes the existing database tests, which use a temporary SQLite file.

### Findings / remaining
- Invoice figures and checkout totals match because both call `lib/pricing.js` with the same item snapshot and coupon.
- Before the Phase C fix, itemized rendering threw a `TypeError`: pricing line records lacked `price`, `qty`, and `sku`, while `lib/invoice.js` read those fields.
- Before the Phase C fix, rendering an empty order threw a `ReferenceError` because `config` was used by `lib/invoice.js` without being imported.
- At the Phase B checkpoint, characterization tests asserted the then-current failures. Those assertions were updated after approval and the corrections are recorded below.

## Step 2 Ticket 1 — reproduce and fix (2026-12-13)

### Completed work
- Added expected-output regression tests and ran them against the unfixed invoice renderer first: 3 tests failed, 11 passed. Itemized invoices failed at `r.price.toFixed()`; invalid null order input failed while reading `items`. The Phase B empty-order characterization separately reproduced the missing `config` reference as a `ReferenceError`.
- Updated `lib/invoice.js` only for application behavior: imported `config`, enriched computed invoice lines from each stored order item with SKU, quantity, and paise-rounded unit price, and returned an `Invoice unavailable` HTML page for empty or malformed invoice inputs.
- Left `lib/pricing.js`, `lib/tax.js`, `lib/coupons.js`, SQLite schema/data, and authentication implementation unchanged.
- Updated characterization assertions to preserve useful current figure/line-shape coverage while asserting corrected behavior. Updated `docs/architecture.svg` to describe the repaired invoice path.

### Verification executed
- `cmd /c npm test` — 17 tests passed, 0 failed (including database tests against their temporary SQLite file).
- `cmd /c node --check lib/invoice.js` — passed.
- `cmd /c node --check tests/financial-core.test.js` — passed.
- Direct authentication-module check — passed for an owner user; no application server was started.

### Limitations
- The workspace has no `.git` metadata, so Git status and diffs are unavailable.
- The existing `data/shopledger.db` is locked by another process. Tests used a separate temporary SQLite file; this task did not access or write the production/demo database, but a before/after content hash could not be captured.
- Invoice behavior was verified through unit tests, not through a running HTTP server or browser.

## Phase 6 AI capabilities (demo mode) — 2026-12-13

### Completed work
- Added `routes/ai.js` with demo-mode AI endpoints:
  - `/api/ai/insights` — business insights from actual data
  - `/api/ai/ask` — natural language Q&A about sales, khata, stock, finances
  - `/api/ai/parse-bill` — basic natural language bill parsing
- Added AI Assistant tab to frontend with insights dashboard and chat interface.
- Implemented deterministic AI responses using actual application data.
- Added loading states, error handling, and suggestion chips.

### Files changed
- `routes/ai.js` — new AI routes.
- `server.js` — mounted AI routes.
- `public/index.html` — added AI Assistant tab and section.
- `public/css/style.css` — AI assistant styles.
- `public/js/app.js` — AI tab handling, chat functions, insight loading.

### Dependencies added
- None.

### Tests executed
- `npm test` — 9 tests, all passing.
- `node --check` on modified files — passed.
- Manual API tests: `/api/ai/insights`, `/api/ai/ask` — working.

### Test results
- AI insights generation: PASS
- Natural language Q&A: PASS
- Demo mode labeling: PASS

### Known limitations
- AI is in demo mode; no OpenAI API integration yet.
- Natural language parsing is rule-based and limited.
- No real LLM responses; all answers are deterministic templates.
- OpenAI Codex availability remains unverified.

### Next tasks
- Add real OpenAI integration when API key is available.
- Improve natural language bill parsing with better entity extraction.
- Add AI-powered anomaly detection.
- Prepare competition demo and documentation.

## Phase 5 core shop operations — 2026-12-13

### Completed work
- Added product CRUD endpoints (`POST/PUT/DELETE /api/products`).
- Added customer CRUD endpoints (`POST/PUT /api/customers`).
- Added customer statement endpoint (`GET /api/customers/:id/statement`).
- Added stock-in endpoint (`POST /api/inventory/stock-in`).
- Added inventory movements, valuation, and reorder suggestions endpoints.
- Fixed SQLite foreign key constraint issues in `saveAll`.
- Added role-based access control for mutations (owner/manager roles).

### Files changed
- `routes/products.js` — expanded with CRUD and stock adjustment.
- `routes/customers.js` — expanded with CRUD and statement.
- `routes/inventory.js` — new inventory management routes.
- `lib/db.js` — fixed foreign key handling in saveAll.
- `server.js` — mounted inventory routes.

### Dependencies added
- None.

### Tests executed
- `npm test` — 9 tests, all passing.
- Manual API tests: product CRUD, customer CRUD, stock-in, statement, valuation — all working.

### Test results
- Product creation: PASS
- Customer creation: PASS
- Stock-in: PASS
- Customer statement: PASS
- Inventory valuation: PASS

### Known limitations
- No frontend UI for CRUD operations yet.
- No purchase order workflow.
- No bulk import/export.
- Stock movements are stored in JSON field, not normalized table.

### Next tasks
- Add frontend UI for product/customer management.
- Add stock-in UI.
- Add customer statement view.
- Continue with AI integration.

## Phase 4 security and authentication — 2026-12-13

### Completed work
- Added `lib/auth.js` with password hashing (crypto.scrypt), HMAC token generation/verification, and role-based middleware.
- Added `routes/auth.js` with `/api/auth/login`, `/api/auth/logout`, and `/api/auth/me` endpoints.
- Protected all API routes and invoice rendering behind authentication.
- Added login overlay to the frontend with user info display and logout button.
- Added `helmet` security headers and `express-rate-limit` for auth and API endpoints.
- Replaced hardcoded admin export key with role-based authorization (`owner` role required).
- Added public `/api/health` endpoint.
- Installed `cookie-parser`, `helmet`, and `express-rate-limit`.

### Files changed
- `lib/auth.js` — new authentication module.
- `routes/auth.js` — new auth routes.
- `server.js` — security middleware, auth protection, health endpoint.
- `routes/reports.js` — admin export now requires owner role.
- `public/index.html` — login overlay, user chip, logout button.
- `public/css/style.css` — login overlay styles.
- `public/js/app.js` — auth check, login/logout handlers, 401 handling.
- `package.json` — added `cookie-parser`, `helmet`, `express-rate-limit`.

### Dependencies added
- `cookie-parser`
- `helmet`
- `express-rate-limit`

### Tests executed
- `npm test` — 9 tests, all passing.
- Manual API tests: login, protected endpoints, health check, admin export.

### Test results
- Authentication: PASS
- Security headers: PASS (helmet applied)
- Rate limiting: PASS (configured)
- Protected routes: PASS (401 without auth, 200 with auth)

### Known limitations
- At this milestone, authentication still had a weak development fallback password; the later auth-hardening milestone removes that fallback and the credential log.
- No CSRF token mechanism yet (mitigated by SameSite=Strict cookies).
- No password reset or user management UI.
- Session tokens are stateless HMAC tokens; no server-side revocation.

### Next tasks
- Add product/customer CRUD endpoints and UI.
- Add stock-in/purchase entry and stock adjustment workflows.
- Add customer statements and payment allocation.
- Add order lifecycle improvements (draft, confirmed, dispatched).
- Continue with AI integration planning.

## Phase 3 database architecture — 2026-12-13

### Completed work
- Added `lib/db.js` with SQLite schema, migrations, and JSON-to-SQLite seeding.
- Replaced JSON file persistence with SQLite via `lib/store.js` wrapper.
- Added `scripts/migrate-json-to-sqlite.js` for standalone migration.
- Added `tests/database.test.js` for persistence verification.
- Updated `.gitignore` for SQLite files and backups.
- Verified SQLite loads existing seed data correctly.

### Files changed
- `lib/db.js` — new SQLite database layer.
- `lib/store.js` — now wraps SQLite instead of JSON file.
- `server.js` — initializes database on startup.
- `scripts/migrate-json-to-sqlite.js` — migration script.
- `tests/database.test.js` — database tests.
- `.gitignore` — ignore SQLite files and backups.

### Dependencies added
- None (uses Node.js built-in `node:sqlite`).

### Tests executed
- `npm test` — 9 tests, all passing.
- `node --check` on modified files — passed.
- Manual verification: SQLite loaded 12 products, 5 customers, 8 orders, 4 settlements.

### Test results
- Database initialization: PASS
- Product persistence: PASS
- Settlement paise precision: PASS
- JSON-to-SQLite seeding: PASS

### Known limitations
- SQLite is embedded; not suitable for multi-instance deployment.
- No database connection pooling (single connection).
- Migration is one-time; no incremental migration framework yet.
- Existing seed data may contain historical inconsistencies.

### Next tasks
- Add authentication and role-based access.
- Complete product/customer CRUD, stock-in, and audit workflows.
- Add AI copilot features with demo mode.
- Continue lifecycle evidence documentation.

## Phase 2 financial foundation — 2026-12-13

### Completed work
- Added `lib/money.js` for paise-safe monetary parsing and rounding.
- Reworked `lib/store.js` to support atomic JSON writes, backups, and serialized transactions.
- Fixed settlement amount parsing so string inputs no longer concatenate into customer balances.
- Added settlement mode validation and duplicate-settlement detection with idempotency support.
- Fixed inventory stock checks to allow purchasing the exact sellable quantity.
- Fixed inventory release to restore `stock` using the stored order item `id`.
- Fixed order cancellation to restore inventory and reverse khata debit inside a transaction.
- Fixed DD/MM/YYYY date parsing, sorting, and filtering.
- Unified invoice calculations with the authoritative pricing engine.
- Added payment/status validation and stricter quantity validation for order creation.
- Updated the settlement UI to send an idempotency key for retry-safe submissions.
- Added six regression tests covering the corrected financial paths.

### Files changed
- `lib/money.js` — new monetary helper.
- `lib/store.js` — safe persistence and transaction wrapper.
- `lib/ledger.js` — settlement parsing, validation, duplicate detection, balance arithmetic.
- `lib/inventory.js` — stock check/release/adjust fixes.
- `lib/dates.js` — robust Indian date parsing and sorting keys.
- `lib/pricing.js` — paise-safe subtotal calculation.
- `lib/invoice.js` — invoice now uses the same pricing engine as orders.
- `lib/orders.js` — chronological sorting and cancellation timestamp.
- `routes/orders.js` — transaction-wrapped order creation/cancellation and validation.
- `routes/customers.js` — transaction-wrapped settlement endpoint.
- `public/js/app.js` — settlement idempotency key handling.
- `tests/financial-core.test.js` — regression tests.
- `package.json` — test script now runs Node's built-in test runner.

### Dependencies added
- None.

### Tests executed
- `npm test` — 6 tests, all passing.
- `node --check` on modified server/library/route files — passed.

### Test results
- Settlement string parsing: PASS
- Exact-stock purchase: PASS
- Inventory release on cancel: PASS
- Khata debit reversal on cancel: PASS
- DD/MM/YYYY chronological sorting: PASS
- Invoice/pricing parity: PASS

### Known limitations
- Project is still not a Git repository.
- Dependencies are not installed (`node_modules` is absent); the app has not been runtime-tested end-to-end.
- Persistence is still JSON-file based; SQLite/PostgreSQL migration remains pending.
- Existing seed data may contain historical inconsistencies that require reconciliation rather than silent rewriting.
- No authentication, authorization, rate limiting, or security headers yet.
- No AI integration yet; OpenAI Codex availability remains unverified.

### Next tasks
- Reconcile or flag existing seed-data inconsistencies.
- Add database schema/migrations and move toward SQLite.
- Implement authentication and role-based access.
- Complete product/customer CRUD, stock-in, and audit workflows.
- Add AI copilot features with a clearly labelled demo mode until credentials are available.
- Continue lifecycle evidence documentation.

## Phase 1 baseline — 2026-12-13

### Completed work
- Read `analysis/reports/PROJECT_ANALYSIS.md`.
- Inspected runtime and repository state without changing source code.
- Preserved the original project files under `analysis/backups/phase1-baseline-20261213-175057-411622500`.
- Established a failing-test baseline: `npm test` previously exited 1 with `Error: no test specified`.
- Verified `node --check` syntax for the main server and core library files.

### Files changed
- `package.json` — replaced the placeholder test script with Node's built-in test runner.
- `tests/financial-core.test.js` — added regression coverage for financial, inventory, date, and reconciliation defects.

### Dependencies added
- None yet.

### Tests executed
- `npm test` — baseline failed before tests existed (expected).
- `node --check` on `server.js`, `lib/store.js`, `lib/orders.js`, `lib/ledger.js`, `lib/inventory.js`, and `lib/invoice.js` — passed.

### Test results
- Financial defect tests intentionally reproduce known failures before fixes are implemented.

### Known limitations
- Project is not currently a Git repository.
- Dependencies are not installed (`node_modules` is absent).
- No package lockfile exists yet.
- Existing persistence remains a single JSON file pending a safe migration plan.
- OpenAI Codex availability remains unverified; Devin is the tool performing this work.

### Next tasks
- Implement safe persistence/transaction boundaries.
- Fix settlement parsing, customer balance arithmetic, inventory release, exact-stock purchase, date sorting/filtering, invoice consistency, GST consistency, and duplicate settlement prevention.
- Add authenticated financial transaction tests.
- Continue with database architecture and security phases.
