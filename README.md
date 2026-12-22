# Haatly

A multi-vendor marketplace for independent stores in Bangladesh. Buyers can check out products from several shops at once. Each seller receives a separate shipment and can manage only their own items.

![Haatly storefront](docs/storefront.jpg)

[Mobile preview](docs/mobile.jpg) · [Artwork and prompts](docs/artwork.md)

## Run locally

Use Node.js 24.14+ with npm. From the project directory, run

```sh
npm ci
npm start
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). The first run creates a SQLite database with six stores and twelve sample products. No API keys or external database service are required. Use `npm run dev` to restart the server on code changes.

## Try a multi-store purchase

1. Add **Studio Pro Headphones** and **Retro Suede Sneakers** to your cart.
2. Choose **Checkout** → **Continue as buyer**. Use fictional delivery details such as `01700000000` and `Sample road, Dhaka`. Choose **Place order**.
3. Open **View orders**. Both shipments share an order number and have independent progress.
4. Sign out using the account menu. Open **Seller center**, select **SoundSpace** and choose **Continue as seller**.
5. Under **Orders**, advance the headphones from Placed to Processing. The sneaker order belongs to **Stride Studio** and stays unchanged.
6. Under **Products**, edit inventory or create a listing with a photo. Return to the buyer account to inspect the storefront and order history.

Demo accounts are shared by everyone using the same database. Use fictional information only. A store can see delivery details for orders that include its products.

## Features

- **Shopping** — Product and store search, six categories, discounts, price and availability filters, sorting, wishlist and cart.
- **Checkout** — Bangladeshi taka, free shipping, cash on delivery, stock validation and per-store fulfillment.
- **Seller center** — Product photos, listing management, stock counts, order progress and sales totals for delivered shipments.
- **Accounts** — Buyer and seller registration, salted scrypt password hashes, expiring server-side sessions and HttpOnly cookies. Cart and wishlist are saved per account in the current browser.
- **Responsive UI** — HTML, CSS and JavaScript with DM Sans and Lucide assets served locally.

## How checkout works

`src/server.js` routes HTTP requests, authenticates users and checks seller access. `src/store.js` owns the SQLite schema, demo catalog and transactional operations. `public/app.js` renders the storefront and dashboards.

```mermaid
erDiagram
    USERS ||--o{ PRODUCTS : lists
    USERS ||--o{ PURCHASES : places
    PURCHASES ||--|{ SHIPMENTS : groups
    USERS ||--o{ SHIPMENTS : fulfills
    SHIPMENTS ||--|{ LINES : contains
    PRODUCTS ||--o{ LINES : references
```

A checkout starts a SQLite write transaction. The server compares cart prices with current listings, rejects duplicates and checks stock. It creates one shipment per seller, stores a snapshot of each line and deducts stock. Any failure rolls back every write. Historical orders keep the original name, photo and price when a listing changes or is removed.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/store` | Catalog, current account and demo options |
| POST | `/api/register`, `/api/login`, `/api/logout` | Account and session management |
| POST | `/api/demo` | Enter a seeded account when demo mode is enabled |
| GET, POST | `/api/orders` | List purchases or submit a cart |
| POST | `/api/products` | Create a listing |
| PATCH, DELETE | `/api/products/:id` | Update or retire a seller-owned listing |
| GET | `/api/sales` | List the seller's shipments |
| PATCH | `/api/sales/:id` | Advance a shipment by one stage |

## Verification

```sh
npm test
npm run test:ui
```

The API tests exercise registration, access restrictions, order splitting, stock exhaustion, transaction rollback and historical snapshots. Browser tests require Google Chrome installed locally. They use Playwright Core to check three viewport widths, purchase items, fulfill a shipment and manage a listing. Both suites use fresh in-memory databases. GitHub Actions is configured to run them on pushes and pull requests.

## Configuration

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | HTTP bind address |
| `PORT` | `3000` | HTTP port |
| `DB_PATH` | `data/haatly.sqlite` | Persistent database file |
| `DEMO` | `1` | Set to `0` to disable demo login and seeding. Start with a fresh database to omit sample data. |
| `SECURE_COOKIE` | unset | Set to `1` behind HTTPS |

## Scope

This is a portfolio demo. Prices, ratings, verification badges and inventory are sample data. Payments are cash on delivery. Courier integration, real payment processing, payouts, refunds and user-submitted reviews are outside this version.

Keep demo mode local. Before serving real customers, use a fresh database with demo mode disabled, add HTTPS, sign-in throttling, upload validation, backups and privacy controls. Hosting requires a Node.js process and persistent storage. GitHub Pages cannot run the API.

## Credits

DM Sans is provided by Fontsource under the SIL Open Font License. Lucide icons are distributed through `lucide-static`. Product imagery was generated for this demo with OpenAI Imagegen.
