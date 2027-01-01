# NexCart – E-Commerce Web Application

NexCart is a responsive full-stack e-commerce demonstration built with React and FastAPI, with a database-backed product catalogue, accounts, inventory, orders, and admin dashboard. It also works as a guest-only frontend demo if the backend is unavailable.

## Features

- Browse products fetched from the DummyJSON API.
- Search products by name.
- Filter products by category, price, and rating.
- Sort products.
- View detailed product information.
- Add and remove products from the wishlist.
- Add products to the shopping cart and update quantities.
- View order summaries.
- Complete a demo checkout with Cash on Delivery.
- Persistent customer carts, wishlists and orders; LocalStorage for guests.
- Responsive user interface.

## Technologies Used

- React
- JavaScript
- CSS
- React Router
- FastAPI and SQLAlchemy (SQLite local; PostgreSQL configurable)
- Vite
- DummyJSON API
- Browser LocalStorage

## Installation and Setup

1. Clone the repository:

   ```bash
  git clone https://github.com/AzaanAqeel24/NexCart.git
   ```

2. Navigate to the project directory:

   ```bash
   cd NexCart
   ```

3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open the local URL displayed in your terminal.

## Important Note

NexCart is an academic demonstration project. It does not process real payments or manage actual product inventory. Product information is provided by the DummyJSON API, and prices are displayed in PKR using a configurable demonstration conversion rate.

## Developer

Developed as an academic web application project.
## Full-stack local edition

The React storefront still works in guest/demo mode, including the real DummyJSON catalogue. The optional local FastAPI server provides database-backed accounts, inventory, orders, admin operations, and server-authoritative pricing. No actual purchases, card payments or deliveries occur.

### Run on Windows (from the NexCart folder)

The local `.venv` and packages are already installed on the development computer. On a fresh checkout:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm.cmd install
npm.cmd run dev:full
```

Open http://127.0.0.1:5173. Stop any existing Vite or API process before using the combined dev command. If a Vite server is already running, use `npm.cmd run backend` in a separate terminal instead.

- Storefront: http://127.0.0.1:5173
- API docs: http://127.0.0.1:8000/docs
- Account: /account
- Product comparison: /compare
- Admin: /admin (authorized administrators only)
- Health: http://127.0.0.1:8000/api/health

Create a customer through the Sign in / Create account page using fictional test details. Accounts use salted PBKDF2 hashes and HTTP-only session cookies; server state persists in `backend/data/nexcart.db`, excluded from Git. Guest and account carts are intentionally separate. Guest checkout remains a browser-only simulation; signed-in demo orders check and decrement database stock.

To create your own administrator locally, run `npm.cmd run create:admin` and enter a name, email and private password of at least 10 characters in your terminal. Never paste the password into a chat or commit it. Sign in to that account and open the Admin page to add, edit, or hide a product, change inventory and track demo order status. Hiding a product keeps historical order records.

Run `npm.cmd run test:api` for isolated automated API checks and `npm.cmd run build` for the production React build.

### Database and hosting

SQLite works without a separate database installation. SQLAlchemy also supports PostgreSQL using `NEXCART_DATABASE_URL=postgresql+psycopg://...` (provide your own private connection string). PostgreSQL has not been provisioned or integration-tested here. For deployment, serve the frontend and API through the same HTTPS origin, set `NEXCART_APP_ORIGIN` to that origin and `NEXCART_SECURE_COOKIE=1`, provision a managed database and use a proper migrations, secrets, backups and rate-limiting setup. The same-origin Vercel API adapter is configured for a managed PostgreSQL database. Until a database is connected, the deployed app remains a guest-only demo; the API returns 503 instead of writing to ephemeral storage. Do not treat the demo as a production commerce system or enter actual customer/payment information. A real payment gateway, email/password recovery, stronger production operations, and an external security/accessibility review are outstanding.


The 194 original DummyJSON WEBP thumbnails are cached under public/catalogue (about 1.7 MB total). The manifest maps exact source URLs to local images so the storefront continues showing actual product photos even during CDN hiccups.

### Usability check (five volunteers)
Give each person the same task without coaching: find a smartphone under a chosen PKR budget, compare two or three items, add one to the cart and complete demo checkout. Record whether they finish, time taken, any wrong turns, and their one biggest frustration. Use an isolated demo environment or disposable test accounts, not real customer orders. The design has been technically tested; this five-person exercise is a suggested next validation step.


### Vercel deployment

The Vite app and a Python ASGI function share one Vercel project. Set the framework to Vite; configure a persistent, pooled PostgreSQL URL as a secret server-only `NEXCART_DATABASE_URL` (or a Marketplace-provided `POSTGRES_URL` / `DATABASE_URL`), and set `NEXCART_APP_ORIGIN` to the live storefront URL. Vercel enforces secure session cookies automatically. The first API request creates and seeds the demo catalogue. Verify `/api/health` returns `database: postgresql`; a missing database returns HTTP 503. Do not upload the local SQLite database, local user records or credentials. Create a separate administrator on the hosted database using the CLI with a securely supplied database URL.
