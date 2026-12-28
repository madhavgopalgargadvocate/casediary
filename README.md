# Case Ledger

A phone-first app to track cases, part payments and what is still pending.

- **Cases:** serial no., name, date, total, received, pending and description. Open a case to add dated payments.
- **Promised date:** set the day a client promised to pay. Late promises and the next 7 days show in Overview.
  **Add to iPhone Calendar** creates an event at 10:00 am India time on that day.
- **Diary:** court dates on a month calendar, today's list, dates still to be updated, and the next date after court.
- **Overview:** total pending, this month's receipts, a six-month chart and who has waited longest.
- **Settings:** name, PIN, sign out other devices, Excel downloads and recently deleted entries.

## Run on your computer

Copy `.env.example` to `.env.local` and fill in `APP_PIN` and `SESSION_SECRET`.
Leave `DATABASE_URL` empty to use a test database stored in `.data`.

```
npm install
npm run dev
```

Then open http://localhost:3000

## Put it online

1. Push this folder to a **private** GitHub repository.
2. In Vercel, import the repository.
3. In the Vercel project, open Storage and connect a Neon database. This adds `DATABASE_URL`.
4. Add `APP_PIN`, `SESSION_SECRET` and `OWNER_NAME` under Environment Variables. Do not add `DEMO_DATA`.
5. Redeploy. The tables are created during the build.

On the iPhone, open the address in Safari, tap Share, then **Add to Home Screen**.

## Good to know

- `APP_PIN` is the first PIN. Once it is changed in Settings, the new one is kept (hashed) in the database.
- Forgotten PIN: run `update settings set pin_hash = null` in the Neon SQL editor. `APP_PIN` then works again.
- Five wrong PINs lock the PIN screen for 15 minutes.
- Deleted entries are only hidden (`deleted_at`), and can be restored from Settings.
- `npm run build`, then `npm run test:e2e`, tests the whole app in Chrome on a separate throwaway database.
