# BookNest

Online bookstore built as a MERN-style project with **React + Node/Express + MySQL** (Sequelize) in place of MongoDB.

- **Frontend:** React 19, TypeScript, Vite, Redux Toolkit (RTK Query) - hosted on Vercel
- **Backend:** Node.js, Express 5, TypeScript, Sequelize - hosted on Railway
- **Database:** MySQL - hosted on Railway
- **Services:** Cloudinary (book covers), Khalti and Stripe (payments), Brevo (verification email), Google sign-in

## Live links

- Frontend: _add Vercel URL_
- API: _add Railway URL_ (health check: `/api/health`)

## Features

Browse and search books, cart, wishlist, orders, Khalti and Stripe payments, reviews, JWT access plus rotating refresh tokens, Google login, optional email OTP verification, and an admin dashboard for books and order status.

## Local setup

1. Create the database: run `db.sql` in MySQL.
2. Backend:
   ```bash
   cd server
   cp .env.example .env      # fill in the values
   npm install
   npm run db:migrate        # or set DB_SYNC=true once on an empty database
   npm run dev               # http://localhost:5000
   ```
3. Frontend:
   ```bash
   cd client
   cp .env.example .env
   npm install
   npm run dev               # http://localhost:5173
   ```

## Deployment notes

- **Vercel (client):** set `VITE_API_URL` (Railway URL ending in `/api`) and `VITE_GOOGLE_CLIENT_ID`, then redeploy.
- **Railway (server):** build `npm run build`, start `npm start`. Set every variable from `server/.env.example`. `CLIENT_URL` must be the exact Vercel URL and `NODE_ENV=production`.
- **Email verification:** sent through Brevo's HTTPS API (Railway blocks SMTP on non-Pro plans). Set `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` (a sender verified in Brevo). `EMAIL_VERIFICATION_REQUIRED=false` skips OTP for local testing only.
- **Stripe webhook:** `<API URL>/api/payments/stripe/webhook`.
- **Admin user:** set `role = 'admin'` for your user in the `users` table.
