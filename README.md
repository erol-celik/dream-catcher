# dream-catcher

An Android dream journal built around the first minutes after waking up. A morning reminder arrives,
a dream is saved in a few taps, and a streak helps keep the habit going. Once a week the app sums up
the themes that keep coming back.

The app is a React and Vite web app packaged for Android with Capacitor. Entries live on the phone
(Dexie), so it works offline and syncs with the back end when there is a connection.

<p>
  <img src="docs/images/home.png" width="240" alt="Home screen with the streak and today's dream">
  <img src="docs/images/entry.png" width="240" alt="Writing a new dream">
  <img src="docs/images/journal.png" width="240" alt="The dream journal list">
</p>

## What it does

- Quick dream entry, with a morning reminder (Capacitor local notifications)
- Offline first: entries are stored locally and synced later
- Streaks based on dates
- Per-dream analysis: the server asks the OpenAI API for keywords and a sentiment category
- Weekly report of recurring themes
- Short dream facts on cards while an analysis is running; a card does not repeat until all have been seen
- Turkish interface

## Structure

```
backend/    Spring Boot API (Java 21, Spring Security with JWT, MySQL, Flyway migrations)
frontend/   React + Vite app, Dexie for local storage, Capacitor for Android
```

## Running it

### With Docker

```bash
git clone https://github.com/erol-celik/dream-catcher.git
cd dream-catcher
cp .env.example .env     # fill in DB_PASSWORD and JWT_SECRET
docker compose up --build
```

The app opens at `http://localhost:5173`. Without `AI_API_KEY` everything works except dream analysis.

### Back end

You need Java 21 and a MySQL 8 server with a database named `dream_diary`.

```bash
cd backend
export JWT_SECRET="$(openssl rand -base64 48)"   # PowerShell: $env:JWT_SECRET = "..."
./mvnw spring-boot:run                           # Windows: .\mvnw.cmd spring-boot:run
```

Settings are read from environment variables. All but `JWT_SECRET` have development defaults in `application.yml`:

| Variable | Purpose |
|---|---|
| `DB_USERNAME`, `DB_PASSWORD` | MySQL login |
| `JWT_SECRET` | **Required.** Signing key for tokens, at least 32 characters (e.g. `openssl rand -base64 48`). The app does not start without it. |
| `AI_API_KEY` | OpenAI API key. Without a real key, analysis returns `503 AI_UNAVAILABLE`. |

Flyway creates the schema on start.

### Front end

You need Node.js 22.22+, and Android Studio for the Android build.

```bash
cd frontend
cp .env.example .env     # VITE_API_BASE_URL, defaults to http://localhost:8080/api/v1
npm install
npm run dev
```

For Android, set `VITE_API_BASE_URL` in `.env` first, because it is built into the app. Then build the web app and
sync it into the native project:

```bash
npm run build
npx cap sync android
npx cap open android
```

The committed `capacitor.config.json` is the release setup (HTTPS only). To talk to a plain `http://`
back end during development, copy `capacitor.config.dev.json` over it before `npx cap sync android`
(it allows cleartext traffic) and restore the original afterwards.

From the Android emulator the host machine is `http://10.0.2.2:8080/api/v1`. On a physical device,
`adb reverse tcp:8080 tcp:8080` lets the app use `http://localhost:8080/api/v1`.

## Tests

```bash
(cd frontend && npm test)        # Vitest and Testing Library
(cd backend && ./mvnw test)      # integration tests, need Docker (Testcontainers starts MySQL)
```

## Status

A personal project. All rights reserved.
