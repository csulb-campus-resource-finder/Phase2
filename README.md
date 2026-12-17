# CSULB Campus Resource Finder (Phase 1 & Phase 2)

A campus web app and installable PWA for California State University, Long Beach (CSULB) students. Students bring in their class schedule and plan their day around it: campus and indoor navigation, their next class, parking, free food alerts, study spot crowd levels, live campus events, carpooling, a student marketplace, a basic needs directory and rewards. Core pages keep working offline.

---

## Features

**Phase 1**
- **Accounts & sign-in:** registration with password and username checks, then two-factor verification (emailed code or authenticator app/TOTP). The app opens at the login page, and sign-ins expire after 7 days.
- **Class schedule:** import from a screenshot (Tesseract.js OCR) or an `.ics` file, or search the course catalog. List and weekly calendar views.
- **Campus map:** building search, walking/driving directions, "use my location" and **Find my next class**.
- **Indoor navigator:** room search on floor plans, with a step-free route option.
- **Basic needs directory & emergency contacts:** saved on the device, so they work offline.
- **Official resources:** CSULB offices with phone numbers and csulb.edu links.
- **Offline PWA:** service worker cache with an offline banner (see [Testing Offline Mode](#testing-offline-mode-pwa)).

**Phase 2**
- **UC #7 Campus Life planner:** free time between classes, events that fit a break, routes between classes, transit arrivals.
- **UC #8 Parking traffic map:** lot occupancy on a Google map, sorted by distance to your destination or next class, with an overflow lot suggestion. Occupancy is simulated because CSULB doesn't publish live parking data.
- **UC #9 Beach Bites & free food alerts:** list by campus area, post an alert, and send push notifications to students subscribed to that area.
- **UC #10 Study spot crowd check:** anonymous, location-verified check-ins for the Library, Horn Center and USU. Locations are checked, then discarded.
- **UC #11 Campus carpool:** ride offers and requests, route and time matching, accept/decline.
- **UC #12 Community actions & rewards:** Beach Perks points for helping out, redeemable for perks.
- **Live events & clubs** from CSULB Engage, RSVPs, clubs, **marketplace** with safe meetup zones and real-time chat, and **study groups**.
- **Push notifications** for new Beach Bites alerts and new campus events (opt-in).

---

## Tech Stack & Architecture Overview

- **Frontend**: React, TypeScript, Vite; PWA service worker (`public/sw.js`) for offline caching and Web Push
- **Backend**: Node.js with Express and Socket.IO, written in TypeScript and run with `tsx` (`src/server.ts`)
- **Database & ORM**: PostgreSQL on NeonDB, accessed with `pg` and Prisma (`prisma/`, `prisma.config.ts`); raw SQL tables are created on server start
- **Integrations**: Google Maps JavaScript API, CSULB Engage (live events), Tesseract.js OCR (`eng.traineddata`), Nodemailer (Gmail SMTP), `web-push`
- **Testing & CI/CD**: Jest with ts-jest (`tests/`), GitHub Actions (`.github/workflows`) with Neon preview branches
- **Other**: Docker (`Dockerfile`, `docker-compose.yml`), Python database demo (`db_demo.py`)

---

## Project Structure

```text
.
├── .github/workflows/      # CI: build/test and Neon preview branch per pull request
├── prisma/                 # Prisma schema
├── public/                 # Static files, including the service worker (sw.js)
├── src/
│   ├── server.ts           # Express + Socket.IO server (all API routes)
│   ├── frontend/           # App.tsx, pages, AppErrorBoundary, index.tsx
│   ├── components/         # Shared UI (Campus Life, carpool, maps, notifications)
│   ├── phase1/             # Auth, schedule parsing, course catalog
│   └── phase2/             # Routes and services for Phase 2 use cases
├── tests/                  # Jest test suites
├── Dockerfile
├── docker-compose.yml
├── db_demo.py
├── eng.traineddata
├── index.html
├── jest.config.ts
├── package.json
├── prisma.config.ts
├── test-db.ts
├── tsconfig.json
└── vite.config.ts
```

---

## Prerequisites

* **Node.js & npm** (frontend, backend, Prisma and Jest)
* **PostgreSQL** (a NeonDB project, or a local PostgreSQL instance)
* **Python 3** (optional, only for `db_demo.py`)
* **Google Chrome or Edge** (for testing offline mode and push notifications)

---

## Setup & Installation

1. **Clone the repository** and open the project root (the folder with `package.json`).
2. **Install Node.js dependencies**
   ```bash
   npm install
   ```
3. **Configure environment variables**: create a `.env` file in the project root (see the template below).
4. **Database tables**: the server creates and updates its tables when it starts. Don't run `prisma db push --force-reset` or `--accept-data-loss` against the shared database, because they delete data.
5. **Optional: check the database connection**
   ```bash
   npx tsx test-db.ts
   ```
   or, inside your Python virtual environment:
   ```bash
   python db_demo.py
   ```
   Both should report a successful connection and list test records.

---

## `.env` Template & How to Get Each Value

Create a `.env` file in the root of the repository. It is listed in `.gitignore`; never commit it.

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
MFA_ENCRYPTION_KEY=
EMAIL_USER=
EMAIL_PASS=
JWT_SECRET_KEY=
JWT_SECRET=
VITE_GOOGLE_MAPS_API_KEY=
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:you@example.com
```

### How to Fill In Each Variable

* **`DATABASE_URL`**: in the [Neon Console](https://console.neon.tech/), open the project, go to **Dashboard → Connection Details**, and copy the pooled connection string (with `?sslmode=require`). If it was ever shared publicly, reset the role password in Neon and update this value.

* **`MFA_ENCRYPTION_KEY`**: a random 32-byte key:
  ```bash
  openssl rand -hex 32
  ```
  or `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

* **`JWT_SECRET_KEY` and `JWT_SECRET`**: random signing secrets, for example `openssl rand -hex 32` for each.

* **`EMAIL_USER` and `EMAIL_PASS`**: the Gmail address that sends verification codes and confirmations, and a Gmail **App Password** (Google Account → Security → 2-Step Verification → App passwords), not your normal password. Without them, the app runs but emails aren't sent.

* **`VITE_GOOGLE_MAPS_API_KEY`**: in the [Google Cloud Console](https://console.cloud.google.com/), enable the **Maps JavaScript API**, create an API key under **APIs & Services → Credentials**, and restrict it to your site's addresses. Without it, maps show a simple fallback.

* **`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`**: keys for push notifications. Generate them once:
  ```bash
  npx web-push generate-vapid-keys
  ```
  Paste each key with no quotes or spaces. Set `VAPID_SUBJECT` to `mailto:` plus a contact email. Without them, the app runs, and the notification card says notifications aren't set up yet.

Restart the server after changing `.env`; it only reads the file on start.

---

## Running the Application

| Script | What it does |
|---|---|
| `npm run start` / `npm run server` | Backend API on **http://localhost:3001** (both run `src/server.ts`) |
| `npm run client` | Vite dev frontend on **http://localhost:5173** (forwards `/api` to port 3001) |
| `npm run dev` | Runs both of the above in one terminal |
| `npm run build` | Builds the production frontend into `dist/` |
| `npm test` | Runs the Jest test suites |

**For development**, run the backend and frontend together:
```bash
npm run dev
```
or in two terminals:
```bash
npm run start     # terminal 1
npm run client    # terminal 2
```
Then open **http://localhost:5173**. The dev server listens on your network too, so you can open the app from a phone on the same Wi-Fi using your computer's IP address and port 5173.

**For the built app** (what users get, and what works fully offline):
```bash
npm run build
npm run start
```
Then open **http://localhost:3001**. Express serves the built app from `dist/` along with the API.

---

## Testing Offline Mode (PWA)

The service worker (`public/sw.js`) saves the app and the data you have viewed. When there's no connection, the app loads from that saved copy and shows a red **"You're offline"** banner. Basic needs, emergency contacts, your schedule and other pages you visited keep working. Features that need live data (posting, RSVPs, live events, Google Maps) say they need an internet connection.

Use Chrome or Edge in a normal window (not Incognito, and not VS Code's built-in browser). `localhost:5173` and `localhost:3001` are separate sites with separate sign-ins and caches, so sign in and test on the same one.

### Option A: Fully offline, no servers running (recommended for demos)

1. Build and start the app while online:
   ```bash
   npm run build
   npm run start
   ```
2. Open **http://localhost:3001**, sign in, and visit the pages you want offline (Schedule, Basic Needs, Profile, Campus Life).
3. Optional: in DevTools (F12) → **Application → Service Workers**, check that `sw.js` is "activated and running". Under **Cache Storage** you'll see the saved files and data.
4. Go offline:
   - stop the server with **Ctrl + C**, and
   - turn on **airplane mode** (or DevTools → **Network** → **Offline** if you need Wi-Fi for a call or projector).
5. Reload (**F5**) or open a new tab to `http://localhost:3001`. The app opens with the offline banner and your saved data.
6. To go back online, turn off airplane mode, run `npm run start` again and reload.

### Option B: Offline with your dev servers running

1. Run `npm run start` and `npm run client` as usual.
2. Open **http://localhost:5173**, sign in, press **Ctrl + Shift + R** once, and visit the pages you want offline.
3. Turn on **airplane mode** and keep both terminals running.
4. Reload. The server can't reach Neon, so the service worker serves your saved data and the offline banner appears.

### Notes

- When offline, a fresh open skips the login page if you have a saved, unexpired sign-in, since signing in needs the internet. **Sign Out** removes your saved data from the offline cache.
- If DevTools stops on a Google Maps error while offline, that's the debugger, not a crash. Press **F8** and uncheck **Pause on caught/uncaught exceptions** under **Sources → Breakpoints**.
- After code changes, run `npm run build` again before testing Option A.
- If any page crashes, the app shows a "Something went wrong" screen with a **Go to Dashboard** button instead of a blank page.

---

## Push Notifications

1. Add the VAPID keys to `.env` (see above) and restart the server.
2. In the app, open **Events & Clubs**, scroll to **Campus Notifications**, pick the alert types and campus areas, and click **Turn on notifications**. Allow notifications when the browser asks.
3. To test, post a Beach Bites alert in one of your selected areas. A notification appears even if the app is closed. The server also checks CSULB Engage every 15 minutes and announces newly posted events.

If you see "Registration failed – push service not available": in Brave, turn on **Use Google services for push messaging** (`brave://settings/privacy`). Otherwise use a normal Chrome or Edge window (not Incognito), or try another network. On iPhone, add the app to the Home Screen first.

---

## Running Tests & CI

* **Jest test suites** (in `tests/`):
  ```bash
  npm test
  ```
  Suites that need a running server or a generated Prisma client may fail when run alone; run `npx prisma generate` first.
* **Database connection test**: `npx tsx test-db.ts` or `python db_demo.py` (see Setup).
* **GitHub Actions** (`.github/workflows`): pull requests run the build and tests, and create a Neon preview branch. The Neon workflow needs a `NEON_API_KEY` repository secret and a `NEON_PROJECT_ID` repository variable.

---

## Notes & Current Status

* Phase 1 and Phase 2 use cases are implemented; see the **About** page in the app for the full feature list.
* Parking occupancy is simulated (CSULB has no public live parking feed); lot and building positions come from OpenStreetMap.
* Never commit `.env` or `dist/`; both are in `.gitignore`.