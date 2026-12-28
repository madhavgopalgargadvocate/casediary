# Case Ledger

A phone-first app to track cases, part payments and what is still pending.

- **Cases:** serial no., name, date, total, received, pending and description. Open a case to add dated payments.
- **Promised date:** set the day a client promised to pay. Late promises and the next 7 days show in Overview.
  **Add to iPhone Calendar** creates an event at 10:00 am India time on that day.
- **Overview:** total pending, this month's receipts, a six-month chart, who has waited longest, and an Excel download.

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

- Changing `APP_PIN` and redeploying signs out every device.
- Five wrong PINs lock the PIN screen for 15 minutes.
- Deleted entries are only hidden (`deleted_at`), so they can be recovered from the database.
- `npm run build`, then `npm run test:e2e`, tests the whole app in Chrome on a separate throwaway database.
