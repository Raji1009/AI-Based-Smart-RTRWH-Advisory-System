# 🌧️ Rainwater Harvesting Advisory System — React + Express + Node + MySQL

**AI-Based Smart Advisory System for Rooftop Rainwater Harvesting:
Site-Specific Feasibility Assessment and Structure Recommendation**

Enter a house's roof, occupants, garden, rainfall, soil, groundwater depth
and slope. The app tells you:

- how much rainwater the roof can harvest in a year,
- the recommended storage tank size,
- what percentage of non-potable demand that covers,
- how much water overflows,
- whether the site passes a preliminary groundwater recharge-pit screening,
- a month-by-month breakdown,
- and Random Forest ML estimates beside the simulator results.

The form starts with the paper's hypothetical Coimbatore-like example house
(120 m² RCC roof, 4 people, 30 m² garden, 700 mm rain): **68,952 L harvest,
5,500 L tank, 70.18% coverage, 13,622 L overflow**.

---

## 1. The stack in this app

This app started as MERN (MongoDB · Express · React · Node), then the
database was switched to **MySQL** because SQL is easier to learn and query
for this project. So it is no longer strictly "MERN" — the **M** is now
MySQL instead of MongoDB. (The folder keeps its old name
`rtrwh-mern-app` so links and deployment settings do not break.)

| Technology | Its job in THIS app |
|---|---|
| **MySQL** | Relational database. Stores user accounts (`users`), login sessions (`sessions`) and every calculation (`calculations`, tagged with `user_id`) so each user sees only their own history and you can run SQL queries on it. |
| **Express** | Backend web framework. Receives requests from React, runs the simulator + ML model, returns JSON. |
| **React** | Frontend. The form, result cards, monthly table and history you see in the browser. |
| **Node.js** | Runs JavaScript on the server (Express, simulator, ML training all run in Node). The `mysql2` package talks to MySQL. |

Everything is JavaScript — even the Random Forest is trained in Node
(`server/src/randomForest.js`), so there is **no Python needed** to run or
deploy this version.

## 2. Architecture — what happens when you press Calculate

```text
React form (client/)
    │  user fills inputs, presses Calculate
    ▼
POST /api/predict  ──JSON──►  Express server (server/src/index.js)
                                  │
                                  ├─ validation.js   checks inputs, friendly errors
                                  ├─ simulator.js    monthly water-balance physics
                                  ├─ mlModel.js      Random Forest estimates
                                  └─ MySQL           saves the calculation (if connected)
                                  │
    ◄──────────── JSON result ────┘
React re-renders: result cards, recharge-pit reasons,
monthly table + bars, ML-vs-simulator, history list
```

Other API routes: `GET /api/health`, `GET /api/model-info` (honest ML
metrics), `GET /api/history` (your saved calculations), and the auth routes
below. `/api/predict` and `/api/history` require login.

### Login — how it works

1. **Register** (`POST /api/auth/register`): name, email and password.
   The password is hashed with Node's built-in **scrypt** (random salt per
   user) and stored as `scrypt$<salt>$<hash>` in `users.password_hash` —
   the plain password is never stored anywhere.
2. **Login** (`POST /api/auth/login`): the server re-hashes what you typed
   and compares safely. Wrong email or password both get the same generic
   "Invalid email or password" reply.
3. On register/login the server creates a random **session token**, stores
   only its SHA-256 hash in the `sessions` table (7-day expiry), and sends
   the token to your browser as an **httpOnly cookie** — page JavaScript
   cannot read it. No JWT secret environment variable is needed.
4. `GET /api/auth/me` tells React who is logged in; **Logout**
   (`POST /api/auth/logout`) deletes the session row and clears the cookie.
5. Every calculation is saved with your `user_id`, and history is
   `WHERE user_id = ?` — so each user sees only their own calculations.

Accounts and sessions live in MySQL, so login needs `MYSQL_URL` set.
Without a database the pages and public API still serve, but
register/login answer `503` explaining that a database is required.

## 3. Folder tour (file by file)

```text
rtrwh-mern-app/
├── package.json          Root scripts: dev / build / start / test (npm workspaces)
├── .env.example          Copy to .env — PORT and MYSQL_URL live there
├── Procfile, render.yaml Deployment config for Render (free tier)
├── client/               ── React frontend (built with Vite) ──
│   ├── index.html        The single page React mounts into
│   ├── vite.config.js    Dev server + /api proxy to Express on port 5000
│   └── src/
│       ├── main.jsx      Entry point: renders <App />
│       ├── App.jsx       Main page: login gate, form/result state, layout
│       ├── api.js        All fetch() calls to the backend, in one place
│       ├── styles.css    Plain CSS (no UI library)
│       └── components/
│           ├── InputForm.jsx     The household input form
│           ├── ResultCards.jsx   Harvest/tank/coverage/overflow + pit reasons
│           ├── MonthlyTable.jsx  Month-by-month table with CSS bars
│           ├── MlComparison.jsx  ML estimate vs simulator + metrics note
│           ├── AuthPage.jsx      Login / register form
│           └── HistoryList.jsx   Your saved calculations from MySQL
└── server/               ── Express backend ──
    ├── data/
    │   └── rtrwh_synthetic_dataset.csv   3,000 synthetic scenarios (ML training)
    ├── src/
    │   ├── index.js        Express app + all API routes + serves built client
    │   ├── simulator.js    The physics: monthly bucket model, tank choice, pit rules
    │   ├── validation.js   Input checking with per-field error messages
    │   ├── randomForest.js Random Forest implementation (100 trees, seeded)
    │   ├── mlModel.js      Trains forests on the dataset, honest holdout metrics
    │   ├── db.js           MySQL pool + table creation/migration (if MYSQL_URL set)
    │   ├── auth.js         scrypt password hashing, session tokens, cookies
    │   ├── authRepository.js        users + sessions INSERT/SELECT
    │   └── calculationsRepository.js   INSERT/SELECT for saved calculations
    ├── sql/
    │   └── schema.sql      users / sessions / calculations tables (learn SQL here)
    └── tests/
        ├── simulator.test.js   Simulator tests (Coimbatore exact, TC-SIM-04, pit rules)
        └── auth.test.js        Hash/verify, token, cookie, validation tests
```

Start reading with `server/src/simulator.js` (the science), then
`server/src/index.js` (the API), then `client/src/App.jsx` (the page).
Every file is commented for learning.

## 4. How to run it locally

You need **Node.js 18 or newer** (check with `node --version`; download from
<https://nodejs.org> if needed).

### Mac / Linux (Terminal)

```bash
cd rtrwh-mern-app
npm install        # installs client + server dependencies (one time)
npm run dev        # starts Express (5000) and React (5173) together
```

Then open <http://localhost:5173> in your browser.

### Windows (PowerShell or Command Prompt)

```bat
cd rtrwh-mern-app
npm install
npm run dev
```

Then open <http://localhost:5173>. (If `npm` is "not recognized", install
Node.js from <https://nodejs.org>, then close and reopen the terminal.)

### Other commands

```bash
npm test           # unit tests (simulator + auth)
npm run build      # build the React client into client/dist
npm start          # production mode: Express serves API + built client on PORT (default 5000)
```

Notes:

- The **first calculation takes a few seconds** because the Random Forest
  models train on first use (from the CSV dataset) and are then cached in
  memory. The server also warms them up at startup.
- Login needs MySQL (accounts/sessions/history are stored there), so set
  `MYSQL_URL` in `.env` — see section 6. Without it the pages load, but
  register/login explain that a database is required.

## 5. How to use the application

0. **Register** with your name, email and a password (8+ characters), or
   log in if you already have an account. Your saved calculations are
   private to your account. Use **Logout** in the header when done.
1. The form is pre-filled with the Coimbatore example. Press **Calculate**
   and check you get 68,952 L harvest / 5,500 L tank / 70.18% coverage.
2. Change the values to your own house:
   - **PIN code** — optional, 6 digits. For now it is only a label (see
     Limitations).
   - **Roof area + material** — bigger/roof-material runoff (Metal 0.90 >
     RCC 0.85 > Tile 0.75) means more harvest.
   - **Occupants + garden** — drive demand (45 L/person/day +
     1.2 L/m² garden/day, non-potable uses only).
   - **Annual rainfall** — enter manually for your area.
   - **Soil, groundwater depth, slope** — used only for the recharge-pit
     screening.
3. Read the results:
   - **Recommended tank** = smallest tank (500–20,000 L) supplying at least
     90% of what a 20,000 L tank would supply. Bigger tanks cost more but
     add little beyond this point.
   - **Recharge pit** shows ✅/❌ per rule so you can see *why* it passed or
     failed (soil not Clay, groundwater ≥ 3 m, slope ≤ 5%, overflow > 0).
   - **Monthly table** — most rain arrives Oct–Nov in this profile; watch
     the tank fill then and empty through dry months.
   - **ML vs simulator** — the Random Forest estimate should be close to the
     simulator. The simulator is the reference; ML is the fast approximation.
   - **Warnings** (yellow box) appear if an input is outside the range the
     ML model was trained on — the simulator answer still applies, but treat
     the ML estimate with extra caution.
4. Try this experiment: set occupants to 1, then to 8, and watch the tank
   size and coverage change. Then set soil to Clay and see the pit fail.

## 6. Connect MySQL (required for login + history)

Accounts, sessions and history saving need a MySQL database and one
environment variable, `MYSQL_URL`, in this format:

```text
mysql://username:password@host:3306/database_name
```

When the server connects it automatically creates the `users`, `sessions`
and `calculations` tables (see `server/sql/schema.sql`), so an empty
database is enough — you never create tables by hand. If your database
predates login, it also adds `calculations.user_id` automatically; older
rows keep `user_id = NULL` and belong to nobody.

⚠️ **Never commit `.env` to GitHub and never share your connection string
in chat** — it contains your database password. It is already listed in
`.gitignore`. Only `.env.example` (no real values) belongs in the repo.

### Option A — free cloud MySQL (needed for the Vercel deployment)

Vercel cannot run a MySQL server itself, so the deployed app needs a cloud
MySQL. Two free options:

- **TiDB Cloud Serverless** (<https://tidbcloud.com>) — MySQL-compatible,
  generous free tier. Create a free Serverless cluster, then
  **Connect** → copy the connection string. It looks like
  `mysql://<user>.<cluster>:<password>@gateway01.<region>.prod.aws.tidbcloud.com:4000/<database>?ssl-mode=VERIFY_IDENTITY`.
  TiDB requires TLS: also set `MYSQL_SSL=true`.
- **Aiven for MySQL** (<https://aiven.io>) — free tier when available.
  Create a MySQL service, copy its **Service URI**. Aiven also requires
  TLS: set `MYSQL_SSL=true`.

Then, in **Vercel → your project → Settings → Environment Variables**, add:

- `MYSQL_URL` = your connection string
- `MYSQL_SSL` = `true` (for TiDB/Aiven)

Redeploy (Deployments → ⋯ → Redeploy). Open
`https://<your-app>.vercel.app/api/health` — it should say
`"database_connected": true`. Register, press Calculate, and the result
will appear in Your saved calculations.

### Option B — MySQL on your own laptop (for learning)

1. Install MySQL 8 (or MariaDB) and start it.
2. Open the MySQL CLI as root and create a database + a user for the app:

```sql
CREATE DATABASE rtrwh;
CREATE USER 'rtrwh_user'@'localhost' IDENTIFIED BY 'choose_a_password';
GRANT ALL PRIVILEGES ON rtrwh.* TO 'rtrwh_user'@'localhost';
FLUSH PRIVILEGES;
```

3. Copy `.env.example` to `.env` and set:

```text
MYSQL_URL=mysql://rtrwh_user:choose_a_password@localhost:3306/rtrwh
```

4. Restart the server (`npm run dev`). You should see
   "Connected to MySQL." You can now register/log in, and calculations
   save to your account's history.

### The schema — and SQL you can practise

Three tables: `users` (accounts, scrypt password hashes), `sessions`
(login sessions, hashed tokens) and `calculations` (one row per
calculation, tagged with `user_id`). Important calculation fields are real
columns; the full inputs/simulator/ML objects are also stored as JSON
columns. Full DDL: `server/sql/schema.sql`. Try these in MySQL Workbench
or the CLI:

```sql
-- Latest 10 calculations
SELECT id, pin_code, roof_area, recommended_tank_l, demand_coverage_pct, created_at
FROM calculations
ORDER BY created_at DESC
LIMIT 10;

-- Only houses where the recharge pit passed
SELECT id, soil_class, gw_depth, annual_overflow_l
FROM calculations
WHERE recharge_pit_recommended = 1;

-- Average tank size and coverage across all saved houses
SELECT COUNT(*) AS houses,
       AVG(recommended_tank_l) AS avg_tank_l,
       AVG(demand_coverage_pct) AS avg_coverage_pct
FROM calculations;

-- Biggest roofs first
SELECT id, roof_area, roof_material, annual_harvest_l
FROM calculations
ORDER BY roof_area DESC;

-- Calculations with the owner's name/email (JOIN users + calculations)
SELECT u.name, u.email, c.id, c.recommended_tank_l,
       c.demand_coverage_pct, c.created_at
FROM calculations c
JOIN users u ON u.id = c.user_id
ORDER BY c.created_at DESC;

-- How many calculations has each user saved? (LEFT JOIN keeps new users)
SELECT u.name, u.email, COUNT(c.id) AS saved_calculations
FROM users u
LEFT JOIN calculations c ON c.user_id = u.id
GROUP BY u.id, u.name, u.email
ORDER BY saved_calculations DESC;

-- Who is currently logged in? (sessions not yet expired)
SELECT u.name, u.email, s.created_at AS logged_in_at, s.expires_at
FROM sessions s
JOIN users u ON u.id = s.user_id
WHERE s.expires_at > NOW();
```

The server code that runs INSERT/SELECT is
`server/src/calculationsRepository.js` — notice the `?` placeholders
(parameterized queries). That is the safe way to put values into SQL.

## 7. Deploy on Vercel (free tier)

On Vercel the React client is served as static files and the Express API
runs as one serverless function (`api/index.js` exports the Express app;
`vercel.json` rewrites `/api/*` to it and bundles the dataset CSV).

1. Push this folder to GitHub.
2. Create a free account at <https://vercel.com> (sign in with GitHub).
3. **Add New → Project**, import your repository.
4. Set **Root Directory** to `rtrwh-mern-app`. Vercel reads `vercel.json`
   for the install/build commands and output folder — no other settings
   are needed.
5. In **Environment Variables**, add `MYSQL_URL` (and
   `MYSQL_SSL=true` for TiDB/Aiven) — login and history need it, see
   section 6. No other auth variable is required.
6. Deploy. Your app gets a public URL like
   `https://rtrwh-mern-app.vercel.app`.

The first calculation on a cold serverless instance trains the ML models
and takes a few seconds; after that it is fast.

## 7b. Deploy on Render (free tier, alternative)

This app deploys as **one** Node web service: Express serves both the API
and the built React client, so there is no separate frontend hosting.

1. Push this folder to GitHub.
2. Create a free account at <https://render.com> (sign in with GitHub).
3. **New → Web Service**, connect your repository.
4. Settings:
   - **Root Directory:** `rtrwh-mern-app` (the folder containing this README;
     leave blank only if this folder is the repository root)
   - **Runtime:** Node
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
5. In **Environment**, add `MYSQL_URL` with your cloud MySQL connection
   string, plus `MYSQL_SSL=true` for TiDB/Aiven (login/history need it).
   Render sets `PORT` automatically; do not hard-code it.
7. Deploy. Your app gets a public URL like
   `https://rtrwh-mern-app.onrender.com`.

Free-tier behaviour to expect: the service sleeps after inactivity, so the
first visit after a break takes ~30–60 seconds to wake, plus a few seconds
while the ML models train. After that it is fast.

## 8. The model — honest numbers

- Dataset: 3,000 **synthetic** household scenarios generated by the research
  pipeline (seed 42). Train/test split: 2,400 / 600 rows.
- The simulator is the reference calculation. The Random Forest only learns
  to *approximate* the simulator quickly — good ML scores mean "close to the
  simulator on synthetic data", **not** proven accuracy on real houses.
- **Corrected Python paper metrics** (scikit-learn Random Forest, 250 trees,
  600 held-out scenarios): harvest R² **0.9958**, MAE 2,543.46 L; tank R²
  **0.8425**, MAE 991.89 L.
- **This app's JavaScript model** retrains the forest in Node (100 trees,
  binned split thresholds, no feature scaling — forests don't need it), so
  its holdout metrics differ slightly. The real numbers are computed live
  and shown in the app and at `GET /api/model-info` — quote those for this
  app, and the Python numbers for the paper.

## 9. Limitations and future work

- **PIN code is a label only.** Live PIN-code lookup and live data are not
  integrated yet. Future work: India Post PIN directory → location, IMD
  gridded rainfall, CGWB groundwater depth, SoilGrids soil class, so users
  only enter roof/occupants/garden.
- Rainfall uses a fixed illustrative seasonal profile, not your city's real
  monthly pattern.
- Demand covers non-potable uses only (45 L/person/day + garden).
- The recharge-pit check is a preliminary screening rule, not a
  geotechnical/hydrogeological design.
- This is a preliminary advisory tool, not a construction design. Confirm
  roof structure, plumbing, water quality, soil infiltration and local
  rules with a qualified professional before installing anything.

## 10. One-minute viva explanation

> "My project is an AI-based smart advisory system for rooftop rainwater
> harvesting, built as a React, Express, Node and MySQL web application. The user enters roof area and
> material, occupants, garden area, annual rainfall, soil, groundwater depth
> and slope in the React frontend. The Express backend runs a monthly
> water-balance simulator: each month, harvest equals rainfall minus a 2 mm
> loss, times roof area, times the runoff coefficient; demand is 45 litres
> per person per day plus 1.2 litres per square metre of garden. The
> simulator tries tank sizes from 500 to 20,000 litres and recommends the
> smallest tank that supplies at least 90 percent of what the largest tank
> would supply, and it screens recharge-pit suitability with soil,
> groundwater, slope and overflow rules. Alongside this, a Random Forest
> trained on 3,000 synthetic scenarios estimates harvest and tank size
> quickly — in the paper it reached R² 0.9958 for harvest and 0.8425 for
> tank size on held-out data — while the simulator remains the reference
> answer. Users register and log in with a scrypt-hashed password and a
MySQL-backed session cookie, and each calculation is saved in MySQL under
that user's id, so everyone sees only their own history. For the
> Coimbatore example house, the system estimates 68,952 litres harvested, a
> 5,500-litre tank, and about 70 percent demand coverage. Future work is
> live PIN-code based rainfall, groundwater and soil data."
