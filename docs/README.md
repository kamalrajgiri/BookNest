# 📚 BookNest

**A full-stack online bookstore** built as an internship final project. It follows the MERN architecture (React, Node.js, Express) but uses **MySQL** with Sequelize instead of MongoDB, which suits the strongly related data of a shop: users, books, carts, orders and payments.

| | |
|---|---|
| **Live site** | https://book-nest-dmi7.vercel.app |
| **Author** | Kamal Raj Giri |

---

## Screenshots

| Home | Book details | Cart and checkout |
|---|---|---|
| _[screenshot]_ | _[screenshot]_ | _[screenshot]_ |

| My orders | Notifications | Admin dashboard |
|---|---|---|
| _[screenshot]_ | _[screenshot]_ | _[screenshot]_ |

---

## Features

**Customers**
- Browse and search books by title or author, with price and rating filters and pagination
- Cart and wishlist, with quantities checked against live stock
- Place orders and view order history; order status refreshes automatically every 30 seconds
- Pay with **Khalti** or **Stripe**, resume a pending payment, or switch provider
- Review books (one review per user per book); average ratings update automatically
- **Real-time notifications** (Server-Sent Events) for order placement, payments and status changes, with an unread badge and mark-as-read

**Administrators**
- Create, edit and soft-delete books
- Upload and remove cover images (Cloudinary)
- Move paid orders through `processing`, `shipped` and `delivered`

**Accounts and security**
- Registration with **email OTP verification** (10-minute expiry, resend cooldown, attempt limit)
- Email and password login, plus **Google sign-in**
- Role-based access (`customer`, `admin`) on both the API and the React routes
- Short-lived access tokens kept in memory, with rotating refresh tokens in HttpOnly cookies

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Redux Toolkit (RTK Query), React Router 7, React Hook Form, Yup |
| Backend | Node.js, Express 5, TypeScript (ESM) |
| Database | MySQL, Sequelize 6, custom migration runner |
| Auth | JWT access and refresh tokens, bcrypt, Google ID-token verification |
| Services | Cloudinary (images), Brevo (email), Khalti and Stripe (payments) |
| Hosting | Vercel (frontend), Railway (backend and MySQL) |

---

## Architecture

```mermaid
flowchart LR
  U[Browser] --> F[React app<br/>Vercel]
  F -->|HTTPS + cookies| A[Express API<br/>Railway]
  A --> D[(MySQL<br/>Railway)]
  A --> C[Cloudinary]
  A --> B[Brevo email]
  A --> K[Khalti]
  A --> S[Stripe]
  S -->|webhook| A
```

### Project structure

```
BookNest/
├── client/                 # React frontend
│   └── src/
│       ├── pages/          # Route pages (Books, Cart, Orders, Admin, ...)
│       ├── components/     # Layout, books and shared components
│       ├── features/auth/  # Auth slice and session handling
│       ├── services/       # RTK Query APIs
│       ├── store/          # Redux store
│       └── types/
├── server/                 # Express backend
│   └── src/
│       ├── controllers/    # Request handlers
│       ├── routes/
│       ├── middleware/     # authenticate, authorize, upload
│       ├── models/         # Sequelize models and associations
│       ├── migrations/     # Versioned schema migrations and runner
│       ├── services/       # Email, notifications
│       └── config/         # Environment and database
└── db.sql                  # Creates the booknest_db database
```

---

## Getting started

### Prerequisites
- Node.js 20 or newer
- MySQL 8 (or compatible)
- Accounts for Cloudinary, Brevo, Stripe and Khalti (sandbox is fine), plus a Google OAuth client

### 1. Database
```bash
mysql -u root -p < db.sql
```

### 2. Backend
```bash
cd server
cp .env.example .env     # fill in the values (see below)
npm install
npm run db:migrate       # apply migrations
npm run dev              # http://localhost:5000
```
On a brand-new empty database you can instead set `DB_SYNC=true` once to create the tables, then remove it.

### 3. Frontend
```bash
cd client
cp .env.example .env
npm install
npm run dev              # http://localhost:5173
```

### Scripts

| Where | Command | What it does |
|---|---|---|
| server | `npm run dev` | Start the API with auto-reload |
| server | `npm run build` / `npm start` | Compile TypeScript and run `dist/server.js` |
| server | `npm run db:migrate` / `db:rollback` | Apply or undo migrations |
| client | `npm run dev` | Start Vite dev server |
| client | `npm run build` | Type-check and build for production |

---

## Environment variables

### Server (`server/.env`)

| Variable | Description |
|---|---|
| `PORT`, `NODE_ENV` | Port (Railway sets it) and `development` or `production` |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | MySQL connection |
| `DB_SYNC` | `true` only once to create tables on an empty database |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Each 32+ characters and different |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | For example `15m` and `7d` |
| `CLIENT_URL` | Exact frontend origin, no trailing slash |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `EMAIL_VERIFICATION_REQUIRED` | `true` (default). `false` skips OTP, for local testing only |
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` | Brevo API key and a sender verified in Brevo |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image storage |
| `KHALTI_BASE_URL`, `KHALTI_SECRET_KEY` | Khalti (sandbox: `https://dev.khalti.com/api/v2`) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe |

### Client (`client/.env`)

| Variable | Description |
|---|---|
| `VITE_API_URL` | API base URL ending in `/api` |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID |

---

## Deployment

| Part | Platform | Notes |
|---|---|---|
| Frontend | **Vercel** | Set `VITE_API_URL` and `VITE_GOOGLE_CLIENT_ID`, then redeploy (they are read at build time). `vercel.json` rewrites all paths to `index.html`. |
| API | **Railway** | Build `npm run build`, start `npm start`. Set `NODE_ENV=production` and `CLIENT_URL` to the exact Vercel URL so cross-site cookies work. |
| Database | **Railway MySQL** | Copy the connection values into the `DB_*` variables. |

Checklist:
- **Google sign-in:** add the Vercel URL to *Authorized JavaScript origins* in Google Cloud Console.
- **Stripe webhook:** create an endpoint at `<API URL>/api/payments/stripe/webhook` and subscribe to the `checkout.session.*` events.
- **Email:** Railway blocks outbound SMTP on non-Pro plans, so BookNest sends mail through Brevo's HTTPS API.
- **First admin:** set `role = 'admin'` for your user in the `users` table.

---

## API overview

Base path `/api`. See `server/src/routes/` for the full list.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `/auth/verify-email`, `/auth/resend-verification`, `/auth/login`, `/auth/google`, `/auth/refresh`, `/auth/logout` |
| Books | `GET /books`, `GET /books/:id`; admin: `POST`, `PATCH`, `DELETE`, cover upload and removal |
| Cart | `GET /cart`, `POST /cart/items`, `PATCH` and `DELETE /cart/items/:itemId`, `DELETE /cart` |
| Wishlist | `GET /wishlist`, `POST /wishlist/items`, `DELETE /wishlist/items/:itemId` |
| Orders | `POST /orders`, `GET /orders`, `GET /orders/:id`, `PATCH /orders/:id/cancel`; admin: `PATCH /orders/:id/status` |
| Payments | `POST /orders/:id/pay`, `/verify-payment`, `/verify-stripe-payment`, `/change-payment-provider`, `POST /payments/stripe/webhook` |
| Reviews | `GET /reviews/books/:bookId`, `POST /reviews`, `PATCH` and `DELETE /reviews/:id` |
| Notifications | `GET /notifications`, `GET /notifications/stream` (SSE), `PATCH /notifications/read-all`, `PATCH /notifications/:id/read` |

---

## Real-time notifications

Notifications are pushed to the browser with **Server-Sent Events** (SSE):

1. When an order is placed, paid, cancelled or changes status, the server saves a notification row and signals that user's open stream (`GET /api/notifications/stream`).
2. The stream is authenticated with the access token, sends a keep-alive comment every 25 seconds, and each user only receives their own events.
3. The browser reads the stream with `fetch` (so the `Authorization` header can be sent), and on each event tells RTK Query to refetch the notification list. The unread badge updates within about a second, with no polling.

## Design highlights

- **Stock safety:** order creation, cancellation and payment completion use database transactions with row locks, so two customers cannot buy the last copy.
- **Payments:** amounts are converted to integer paisa. Khalti payments are confirmed with a server-side lookup, and Stripe payments with the return page plus a signed webhook.
- **Sessions:** refresh tokens are stored hashed, rotated on every use, and reuse of a revoked token is rejected.
- **Hardening:** strict input validation, secret-length checks at startup, a CORS allow-list, Helmet headers, rate limiting on auth routes and a JSON error handler.

---

## Roadmap

- [ ] Automated API tests (registration, order creation, payment verification)
- [ ] Book categories and genres
- [ ] Full-text search for large catalogues
- [x] Real-time notifications with Server-Sent Events (no polling)
- [ ] Automatic reconnect for the notification stream, and a shared channel (for example Redis) if the API runs on several servers
- [ ] Real-time order status on the order pages (currently refreshed every 30 seconds)
- [ ] Admin notifications for new paid orders
- [ ] Move all schema management to migrations in production

---



