# Rently

A marketplace for renting things from people nearby: browse, book, pay a (simulated) deposit, sign an agreement, record the item's condition before and after, and settle up. It has renter, owner and administrator dashboards.

Payments, deposits, identity checks and signatures are **simulated**. No money moves, no identity is really verified, and the e-signature is not a certified digital signature.

## Run it

You need Node 20.9 or newer and MongoDB on `localhost:27017`.

```bash
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
npm run seed
npm run dev
```

In `apps/api/.env`, set `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` to two different random values. The file shows the command that makes one.

| | |
|---|---|
| App | http://localhost:3000 |
| API | http://localhost:4000/api |
| API docs (Swagger) | http://localhost:4000/api/docs |

For a production build, run `npm run build`, then `npm start`.

### Two separate areas

| Area | Address | Sign-in |
|---|---|---|
| Renting | `/` and `/dashboard` | `/login`. Browsing needs no account |
| Owners | `/owner` | `/owner/login`, with its own sign-up at `/owner/register` |
| Administration | `/admin` | `/login` |

Each area shows only its own bookings, messages and notifications.

### Demo accounts

The sign-in page has a one-click button for each.

| Role | Email | Password |
|---|---|---|
| Renter | renter.demo@rentmarket.test | `Renter@123` |
| Owner | owner.demo@rentmarket.test | `Owner@123` |
| Administrator | admin.demo@rentmarket.test | `Admin@123` |

The other seeded people use `Demo@1234`. The renter and owner buttons also appear online by default. Set `DEMO_MODE=false` on the API to remove them, which blocks those two accounts as well. The admin button never appears in production, and the public admin password does not work there. The normal seed refuses to run in production.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Both apps, reloading on change |
| `npm run build` / `npm start` | Production build, then run it |
| `npm test` | API and web tests. The API tests need MongoDB, and use their own temporary databases |
| `npm run typecheck` | TypeScript checks |
| `npm run seed` | Adds the sample data. Safe to run again |
| `npm run seed:reset` | Deletes Rently data and loads the samples again. Only runs on a database on this computer |
| `npm run seed:live` | Fills an empty online database with the sample data. See **Put it online** |

## Try the whole journey

1. As a guest, open a product, choose dates and press **Rent now**. After signing in you return to the same dates.
2. Send the request. In another browser, accept it as the owner.
3. Pay as the renter. Choose failure first to see the retry, then success.
4. Both sign the agreement, typing the exact name on the account.
5. The owner files the handover report with photos. The renter confirms it, and the rental starts.
6. The renter returns the item, and the owner files the return report.
7. The renter accepts the result or disputes it. The administrator decides disputes.
8. Both leave a review.

## Connect real services

Everything works without these. Each has a local stand-in until you add it.

| Service | Now | To switch it on |
|---|---|---|
| Cloudinary | Files are kept in `apps/api/.storage` | Set the three `CLOUDINARY_*` values in `apps/api/.env` |
| Google sign-in | The button explains that it is not set up | Set `GOOGLE_CLIENT_ID` in `apps/api/.env` and the same value as `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in `apps/web/.env.local` |
| Email | Links appear on screen in demo mode | **Needs code**: add a mail provider. Without one, production users cannot verify an email or reset a password |
| Payments | Simulated | **Needs code**: replace the simulate step in `modules/payments` with a provider and a signed webhook |
| Identity checks | An administrator approves sample files | **Needs code**: add a verification provider |
| E-signature | Typed name with time and a content hash | **Needs code**: add a certified provider |

## Put it online

1. **Database:** create one on MongoDB Atlas.
2. **API:** deploy it to a host that keeps a server running, such as Render or Railway, from the repository root. Build with `npm install --include=dev && npm run build -w @rently/api` and start with `npm start -w @rently/api`. Set the values in `apps/api/.env.example`, with `NODE_ENV=production`, `FRONTEND_URL` as the website address and `TRUST_PROXY_HOPS=2`. Leave `PORT` to the host. Set the Cloudinary keys, because files on the host's disk can be lost on restart.
3. **Website:** import the repository into Vercel. Set **Root Directory** to `apps/web`, **Framework Preset** to Next.js, and `NEXT_PUBLIC_API_URL` to the API address. Redeploy whenever that address changes.

### Fill the live database

The normal seed gives the admin a public password, so use this one instead. Choose a private admin password of at least 12 characters, with a letter and a number. In PowerShell:

```powershell
$env:LIVE_MONGODB_URI = "your Atlas connection string, with /rently before the ?"
$env:LIVE_ADMIN_PASSWORD = "your private admin password"
npm run seed:live
```

Sign in as `admin.demo@rentmarket.test` with that password. The renter and owner work from the guest buttons. The other sample people cannot sign in, so nobody answers requests sent to them. It never deletes anything, and it stops if sample accounts are already there.

The browser only talks to the website, which passes `/api` requests on to the API. This keeps the sign-in cookie working across two domains.

## How it is built

```
apps/web         Next.js, Tailwind, Framer Motion
apps/api         NestJS and Mongoose, one module for each area
packages/shared  Statuses, dates and pricing, used by both
```

- **Pricing** uses the cheapest mix of daily, weekly and monthly rates. The server recalculates every price and ignores totals sent by the browser.
- **Double booking** is prevented by the database: each product has at most one record per day. Dates are held when the owner accepts, not when a renter asks.
- **Status changes** go through one function that only moves a booking from the status it expects, so two people acting at once cannot both succeed.
- **Transactions** are used when MongoDB is a replica set. On a standalone server the same steps run in order, protected by the unique indexes. Use a replica set in production.
- **Sessions** use a 15-minute access token held in memory and a rotating refresh token in an HttpOnly cookie. Reusing an old refresh token ends the session.
- **Private files** (identity documents and evidence) are served through links that expire after ten minutes. Submitted evidence cannot be changed or deleted through the app.
- **Overdue and unpaid bookings** are checked every five minutes.

### Rules worth knowing

- Days are counted inclusively, in India time.
- A renter who cancels 48 hours or more before the start gets the full rental back, and half after that. The deposit and delivery fee always come back. The service fee does not.
- If the owner cancels or does not turn up, the renter gets everything back.
- Each late day costs 1.5 times the daily rate, taken from the deposit. Administrators can change this, the service fee and the payment window.

## Photos

Product photos are from [Unsplash](https://unsplash.com/license).
