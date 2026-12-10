
# CSULB Campus Resource Finder (Phase 1 & some of Phase 2)

A campus web application and PWA for California State University, Long Beach (CSULB) students featuring interactive campus and indoor navigation, live bus tracking, class schedule parsing (`.ics` and image OCR), authentication with MFA/SSO, marketplace listings, seller chat, study groups, live events, a basic needs directory, and a rewards/gamification engine.

---

## Tech Stack & Architecture Overview

- **Frontend**: React, TypeScript, Vite, PWA Service Worker, Jest
- **Backend**: Node.js, TypeScript, Python scripts/services (including database demo and schedule/OCR utilities)
- **Database & ORM**: PostgreSQL (NeonDB), Prisma (`prisma/`, `prisma.config.ts`), raw SQL & DB test helpers (`test-db.ts`, `db_demo.py`)
- **CI/CD**: GitHub Actions (`.github/workflows`)
- **OCR Asset**: Tesseract English traineddata (`eng.traineddata`) for image-based schedule parsing

---

## Project Structure

```text
.
├── .github/workflows/
├── prisma/
├── public/
├── src/
├── tests/
├── .dockerignore
├── .gitignore
├── Dockerfile
├── README.md
├── db_demo.py
├── docker-compose.yml
├── eng.traineddata
├── index.html
├── jest.config.ts
├── neon-migration-test.txt
├── neon-test.txt
├── package-lock.json
├── package.json
├── prisma.config.ts
├── test-db.ts
├── tsconfig.json
└── vite.config.ts

```

---

## Prerequisites

* **Node.js & npm** (for TypeScript/React frontend, Express/Node backend, Prisma, and Jest)
* **Python 3** (for `db_demo.py` and Python schedule/OCR utilities, plus OCR dependencies if running image parsing locally)
* **PostgreSQL** (local instance or hosted database such as NeonDB)

---

## Setup & Installation

1. **Clone or open the repository**
Navigate to the project root directory containing `package.json`, `vite.config.ts`, and `prisma.config.ts`.
2. **Install Node.js dependencies**
```bash
npm install

```


3. **Set up Python environment (for schedule parsing & DB scripts)**
Create and activate a virtual environment, then install the required Python packages used by `db_demo.py` and the schedule/OCR modules (which reference `eng.traineddata`).
4. **Configure environment variables**
Create a `.env` file in the project root using the template below and follow the instructions on how to obtain each value.
5. **Initialize the database**
* Push/apply the schema from `prisma/` and `prisma.config.ts` to your PostgreSQL database.
* Run `npx tsx test-db.ts` or `python db_demo.py` inside your Python virtual environment to verify database connectivity:
```text
(.venv) C:\Users\HoFamily\Phase1>npx tsx test-db.ts
◇ injected env (7) from .env
(node:28144) Warning: SECURITY WARNING: The SSL modes 'prefer', 'require', and 'verify-ca' are treated as aliases for 'verify-full'.
In the next major version (pg-connection-string v3.0.0 and pg v9.0.0), these modes will adopt standard libpq semantics, which have weaker security guarantees.

To prepare for this change:
- If you want the current behavior, explicitly use 'sslmode=verify-full'
- If you want libpq compatibility now, use 'uselibpqcompat=true&sslmode=require'

See [https://www.postgresql.org/docs/current/libpq-ssl.html](https://www.postgresql.org/docs/current/libpq-ssl.html) for libpq SSL mode definitions.
(Use `node --trace-warnings ...` to show where the warning was created)
Connected to the PostgreSQL database successfully.
=== Starting Database Test ===
[SUCCESS] Inserted Record:
{
  id: 3,
  message: 'Test Run at 2026-12-04T02:10:51.961Z',
  created_at: 2026-12-04T10:10:51.913Z
}

[SUCCESS] Retrieved Records (SELECT):
┌─────────┬────┬────────────────────────────────────────┬──────────────────────────┐
│ (index) │ id │ message                                │ created_at               │
├─────────┼────┼────────────────────────────────────────┼──────────────────────────┤
│ 0       │ 3  │ 'Test Run at 2026-12-04T02:10:51.961Z' │ 2026-12-04T10:10:51.913Z │
│ 1       │ 2  │ 'Test Run at 2026-12-04T02:10:46.694Z' │ 2026-12-04T10:10:46.647Z │
│ 2       │ 1  │ 'Test Run at 2026-12-04T02:00:39.607Z' │ 2026-12-04T10:00:39.872Z │
└─────────┴────┴────────────────────────────────────────┴──────────────────────────┘
=== Database Test Complete ===

```


```text
(.venv) C:\Users\HoFamily\Phase1>python db_demo.py
--- Running Neon Database Demo ---
Saved successfully! ID: 5, Time: 2026-12-04 02:12:48.922991
Retrieved Records:
 - ID: 5 | Name: Test Capstone Resource | Created: 2026-12-04 02:12:48.922991
 - ID: 4 | Name: Test Capstone Resource | Created: 2026-12-04 02:08:55.520924
 - ID: 3 | Name: Test Capstone Resource | Created: 2026-12-04 02:05:49.444939
 - ID: 2 | Name: Test Capstone Resource | Created: 2026-12-04 02:05:37.406274
 - ID: 1 | Name: Test Capstone Resource | Created: 2026-12-04 02:05:32.751816

```





---

## `.env` Template & How to Get Each Value

Create a `.env` file in the root of the repository:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DATABASE?sslmode=require
MFA_ENCRYPTION_KEY=
EMAIL_USER=
EMAIL_PASS=
JWT_SECRET_KEY=
JWT_SECRET=
VITE_GOOGLE_MAPS_API_KEY=

```

### How to Fill In Each Variable

* **`DATABASE_URL`**
* In the [Neon Console](https://console.neon.tech/), open your project and database (`neondb`), then go to **Dashboard / Connection Details** and copy the pooled PostgreSQL connection string (`?sslmode=require`).
* Keep your real password private and never commit `.env` to Git (make sure `.env` is listed in `.gitignore`); if a connection string was ever shared publicly or in chat, reset the role password in Neon and update `DATABASE_URL`.


* **`MFA_ENCRYPTION_KEY`**
* Generate a strong random encryption key (for example, a 32-byte hex or base64 string) using a cryptographic generator rather than typing a guess or word.
* For example, in a terminal with OpenSSL or Node.js:
```bash
openssl rand -hex 32

```


*(Or `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.)*


* **`JWT_SECRET_KEY` and `JWT_SECRET**`
* Generate strong, random signing secrets (for example, `openssl rand -hex 32` or `openssl rand -base64 48`).
* Check your auth and security modules under `src/` to confirm whether your code reads `JWT_SECRET_KEY`, `JWT_SECRET`, or both—you can set each to its own strong random value or match what your auth modules expect.


* **`EMAIL_USER` and `EMAIL_PASS**`
* Set `EMAIL_USER` to the sender email address configured in your email service under `src/` (such as a Gmail address if using Gmail SMTP).
* If using an email provider that requires an **App Password** (such as Gmail with 2-Step Verification enabled), generate an App Password in your account security settings and paste it into `EMAIL_PASS` rather than using your regular login password.


* **`VITE_GOOGLE_MAPS_API_KEY`**
* Go to the [Google Cloud Console](https://console.cloud.google.com/), create or select a project, and enable billing.
* Under **APIs & Services → Enabled APIs & Services**, enable the Google Maps APIs used by your map/navigation views under `src/` (such as **Maps JavaScript API**).
* Go to **APIs & Services → Credentials → Create Credentials → API key**, copy the key into `VITE_GOOGLE_MAPS_API_KEY`, and restrict the key (by HTTP referrers for frontend/Vite usage and by allowed APIs) in Google Cloud.



---

## Running the Application

Run the backend and frontend in separate terminals:

* **Backend**:
```bash
npm run dev

```


* **Frontend** (exposed on your network so the app can be run on any device):
```bash
npx vite --host

```



---

## Running Tests & CI

* **Database Connection Test (`test-db.ts`)**: Run the TypeScript database connectivity test:
```bash
npx tsx test-db.ts

```


Expected output:
```text
◇ injected env (7) from .env
(node:28144) Warning: SECURITY WARNING: The SSL modes 'prefer', 'require', and 'verify-ca' are treated as aliases for 'verify-full'.
In the next major version (pg-connection-string v3.0.0 and pg v9.0.0), these modes will adopt standard libpq semantics, which have weaker security guarantees.

To prepare for this change:
- If you want the current behavior, explicitly use 'sslmode=verify-full'
- If you want libpq compatibility now, use 'uselibpqcompat=true&sslmode=require'

See [https://www.postgresql.org/docs/current/libpq-ssl.html](https://www.postgresql.org/docs/current/libpq-ssl.html) for libpq SSL mode definitions.
(Use `node --trace-warnings ...` to show where the warning was created)
Connected to the PostgreSQL database successfully.
=== Starting Database Test ===
[SUCCESS] Inserted Record:
{
  id: 3,
  message: 'Test Run at 2026-12-04T02:10:51.961Z',
  created_at: 2026-12-04T10:10:51.913Z
}

[SUCCESS] Retrieved Records (SELECT):
┌─────────┬────┬────────────────────────────────────────┬──────────────────────────┐
│ (index) │ id │ message                                │ created_at               │
├─────────┼────┼────────────────────────────────────────┼──────────────────────────┤
│ 0       │ 3  │ 'Test Run at 2026-12-04T02:10:51.961Z' │ 2026-12-04T10:10:51.913Z │
│ 1       │ 2  │ 'Test Run at 2026-12-04T02:10:46.694Z' │ 2026-12-04T10:10:46.647Z │
│ 2       │ 1  │ 'Test Run at 2026-12-04T02:00:39.607Z' │ 2026-12-04T10:00:39.872Z │
└─────────┴────┴────────────────────────────────────────┴──────────────────────────┘
=== Database Test Complete ===

```


* **Python Database Demo (`db_demo.py`)**: Run the Python database demo inside your virtual environment (`.venv`) to insert and retrieve test records:
```bash
python db_demo.py

```


Expected output:
```text
--- Running Neon Database Demo ---
Saved successfully! ID: 5, Time: 2026-12-04 02:12:48.922991
Retrieved Records:
 - ID: 5 | Name: Test Capstone Resource | Created: 2026-12-04 02:12:48.922991
 - ID: 4 | Name: Test Capstone Resource | Created: 2026-12-04 02:08:55.520924
 - ID: 3 | Name: Test Capstone Resource | Created: 2026-12-04 02:05:49.444939
 - ID: 2 | Name: Test Capstone Resource | Created: 2026-12-04 02:05:37.406274
 - ID: 1 | Name: Test Capstone Resource | Created: 2026-12-04 02:05:32.751816

```


* **Jest Test Suites**: Run test suites under `src/` and `tests/` using `jest.config.ts`.
* **GitHub Actions Workflows**: Check `.github/workflows` to see the CI/CD workflows (including Neon PR/schema migration checks) configured for the repository.

---

## Notes & Current Status

* The repository contains Phase 1 and Phase 2 features along with test/verification files such as `neon-test.txt` and `neon-migration-test.txt`.
* Check `package.json`, `prisma.config.ts`, `tsconfig.json`, `vite.config.ts`, `db_demo.py`, `test-db.ts`, and the files inside `src/` if you need to verify specific npm scripts or environment variables.

```
