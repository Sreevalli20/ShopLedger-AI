# ShopLedger AI

ShopLedger AI is a local-first financial operations application for Indian kirana and wholesale shops. It combines point-of-sale billing, stock management, khata credit and settlements, GST calculations and invoices, reconciliation, and a clearly labelled deterministic AI demo.

## Current implementation

- **Server:** Node.js and Express; the server owns prices, discounts, tax calculations, balances, and authentication.
- **Client:** Vanilla HTML, CSS, and JavaScript served by Express.
- **Persistence:** SQLite through Node.js `node:sqlite`. A local `data/db.json`, when present, can seed an empty SQLite store. The `data/` directory is local data and is excluded from Git.
- **Authentication:** Admin sign-in uses `SHOPLEDGER_ADMIN_PASSWORD`; production also requires `SHOPLEDGER_AUTH_SECRET`. There are no default credentials. See [Configuration](#configuration).
- **AI assistant:** Demo mode uses deterministic application logic. It does not call an OpenAI model or require an API key.
- **Tests:** Node's built-in test runner.

## Requirements

- Node.js **22.13.0 or later**. The project uses the built-in `node:sqlite` module, added in Node 22.5; Node 22.13 no longer requires the experimental SQLite flag. See the [Node.js SQLite documentation](https://nodejs.org/api/sqlite.html) and [Node 22.13 release history](https://nodejs.org/en/blog/release/v22.13.0).
- npm (included with Node.js).

## Install and run locally

```powershell
git clone https://github.com/Sreevalli20/ShopLedger-AI.git
cd ShopLedger-AI
npm ci
```

Set an admin password in the current PowerShell session. The value is entered as a secure prompt and is not stored in this repository:

```powershell
$securePassword = Read-Host 'ShopLedger admin password' -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
  $env:SHOPLEDGER_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
}
cmd /c npm start
```

Open `http://localhost:3000` and sign in as `admin`. If `SHOPLEDGER_AUTH_SECRET` is not set outside production, the server generates a random process-local signing key; tokens expire when the server restarts. Set a stable secret in the environment when you need sessions to remain valid across restarts.

The application reads environment variables directly; it does **not** load `.env` files. Keep passwords, signing keys, and shop-specific values in the shell environment or deployment platform's secret manager. Never put real credentials or business/customer records in source, documentation, logs, screenshots, or commits.

## Configuration

Production startup fails unless both authentication variables are provided:

- `NODE_ENV=production`
- `SHOPLEDGER_AUTH_SECRET`: at least 32 bytes, with no surrounding whitespace. Generate a unique random value and store it in a secret manager.
- `SHOPLEDGER_ADMIN_PASSWORD`: at least 16 characters. Use a unique password manager-generated value.

For example, a deployment platform should set those values as private environment secrets. Do not paste real values into a source file or commit them. Development sign-in is disabled until `SHOPLEDGER_ADMIN_PASSWORD` is set.

Optional settings:

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | HTTP listen port | `3000` |
| `SHOPLEDGER_SQLITE_FILE` | SQLite database path | `data/shopledger.db` |
| `SHOPLEDGER_SKIP_SEED` | Set to `true` to skip importing a local JSON seed on first initialization | unset |
| `SHOPLEDGER_SHOP_NAME` | Shop display name | `ShopLedger Demo Shop` |
| `SHOPLEDGER_SHOP_TAGLINE` | Shop subtitle | Generic demo guidance |
| `SHOPLEDGER_SHOP_ADDRESS` | Shop address shown on invoices | blank |
| `SHOPLEDGER_SHOP_PHONE` | Shop phone shown on invoices | blank |
| `SHOPLEDGER_SHOP_GSTIN` | Shop GSTIN shown on dashboard/invoices | blank |
| `SHOPLEDGER_SHOP_STATE_CODE` | Shop state code shown on invoices | blank |

Before issuing real invoices, configure and independently verify the shop's legal identity and GST details. The default profile is intentionally generic and is not a tax-compliance certification.

SQLite files and imported customer/order records stay under `data/`, which is ignored by Git. Back up existing records before migration or deployment. The migration helper is `node scripts/migrate-json-to-sqlite.js`; it reads the local JSON seed and initializes SQLite. Do not run it against production data without a verified backup and reconciliation plan.

## Tests and syntax checks

Run the configured suite:

```powershell
cmd /c npm test
```

The database tests use a temporary SQLite file. For example, check the changed JavaScript files with:

```powershell
node --check lib/auth.js
node --check config.js
node --check server.js
node --check lib/invoice.js
node --check public/js/app.js
node --check tests/auth.test.js
```

## Deployment

No hosting-provider configuration or live deployment is included. Deploy only after reviewing the host's environment-secret setup and persistent-storage behavior. Use one Node.js instance with persistent storage for the SQLite file; this application has not been validated for multi-instance SQLite writes. Set `NODE_ENV=production`, the required auth variables, a production `PORT` if needed, and the shop profile values. Terminate traffic over HTTPS so the production authentication cookie's `Secure` flag is effective. Run the tests and an authenticated invoice/dashboard smoke check on the target before exposing real data.

The repository contains no automatic deployment pipeline. Deployment and production operation have not been verified by this project setup.

## Project layout

```text
config.js          Shop and tax configuration
server.js          Express application entry point
lib/               Pricing, tax, inventory, ledger, orders, auth, SQLite, and invoice logic
routes/            API route modules
public/            Single-page frontend
scripts/           Data migration helper
tests/              Financial, persistence, invoice, and authentication regression tests
docs/               Architecture, progress, and competition documentation
```
