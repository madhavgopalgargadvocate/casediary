# Case Diary

Live at https://mscasediary.vercel.app

A phone-first app to track cases, part payments and what is still pending.

- **Cases:** serial no. (1 for the oldest case, closes up after a delete, shown only when turned on in Settings, never to staff), name, date, total, received, pending and description. Open a case to add dated payments.
- **Promised date:** set the day a client promised to pay. Late promises and the next 7 days show in Overview.
  **Add to iPhone Calendar** creates an event at 10:00 am India time on that day.
- **Diary:** court dates on a month calendar, dates still to be updated, and the chosen day as a table with the columns of the printed page. Court, purpose, next date and contact number are changed right in it.
- **Client and court:** up to three mobiles, each with the name of whose it is (call, WhatsApp in his chat), case no. and CNR, with the official eCourts SMS service.
- **Photos and papers:** photos are made smaller on the phone, PDFs up to 4 MB. Kept in private Vercel Blob storage.
- **UPI QR and receipts:** a payment QR code for any amount, and a WhatsApp receipt for each payment.
- **All cases at once (needs the ecourtsindia.com key):** finds every case of an advocate by name, state and district, a hundred per search, and adds the ticked ones.
- **Print:** a day on Legal (or A4) paper with 45 rows a page, empty ones to write in. Purpose gets the spare width; long texts shrink to 70 percent before they take a second line.
- **Order of courts:** a serial number beside each court in Settings, never the same for two courts. The Diary, the print and the WhatsApp list follow it; courts without a number come after, A to Z.
- **Cases by court:** the Cases tab lists the courts with how many cases each has. Open a court to see its cases, and print one court or all of them. Search and filters count here too.
- **Due list:** in the Diary. Cases whose date has passed without a next date, court by court. Enter the next date there, or print the list with the next date left empty.
- **Kacha diary:** rough notes by date in the Diary, with search and voice. Hide and show it with one button. Staff can read the notes, not write or change them.
- **Rulings for a case (optional, free Groq key):** each case shows rulings from his own files. The AI only names the points of law from the purpose, court, case type and description; names, phone numbers and case numbers are left out. To turn it on, add `GROQ_API_KEY` in Vercel for Production and redeploy. `GROQ_MODEL` changes the model (`openai/gpt-oss-120b`).
- **Purposes:** a list in Settings to choose from in every case and court date, starting with the usual ones. Star the important ones: a day with 4 of them turns orange in the Diary, with 5 red, and the app asks before one more is added.
- **Import from the eCourts app (free):** reads the file made by Export in the official eCourts Services app (`myCases.txt`), adds the cases, and on later imports brings their new dates. Owner only.
- **Find on eCourts (optional, paid):** in New case, searches ecourtsindia.com by party, advocate, case no. or CNR, and fills in the names, CNR, case no., next date, purpose and details. Owner only.
- **Automatic court dates (optional, paid):** asks ecourtsindia.com for the next date, on tap or at 8 pm after a court date has passed.
- **Rulings:** Word files (.doc and .docx) of rulings, read on the phone itself and kept as text. Old Hindi fonts (Kruti Dev, DevLys) become normal Hindi. One search box over all files: Hindi finds English and the reverse, by meaning (`lib/legal.ts`) and by sound (`lib/find.ts`). Each result can be copied, sent on WhatsApp or read at its place in the file. Only for the owner, who can also hide the tab from his own screens in Settings. Staff never see it, and the server refuses them.
- **Speaking:** a microphone in the search boxes and text fields, in Hindi or English. Amounts like "डेढ़ लाख" become numbers. It uses the browser's own speech service, so the voice goes to Apple or Google.
- **Hindi and English, light and dark:** chosen in Settings for each phone. The texts are in `lib/hindi.ts`. In Hindi, names, courts, purposes and notes typed in English are shown in Hindi letters (`lib/names.ts`); what is saved does not change, and a spelling can be put right in Settings. Rulings stay as they are in the file.
- **Staff login:** a second PIN for staff, who see and update cases, court dates and papers. Amounts and descriptions are removed on the server, and staff cannot delete. They can add a case without an amount, which Ankur enters later. Ankur changes the PIN or turns it off in Settings.
- **Evening alert:** at about 8 pm India time, tomorrow's court list and promised payments. Turned on in Settings.
- **Overview:** total pending, this month's receipts, a six-month chart and who has waited longest.
- **Nightly log out:** every login, Ankur's and staff, ends at 12 midnight India time. The PIN is needed again after that.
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
   Also create a **private** Blob store there for photos and papers.
4. Add `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` for alerts (see `.env.example`). Also add `APP_PIN`, `SESSION_SECRET` and `OWNER_NAME` under Environment Variables. Do not add `DEMO_DATA`.
5. Redeploy. The tables are created during the build.

On the iPhone, open the address in Safari, tap Share, then **Add to Home Screen**.

## Automatic court dates

1. Get a key at https://ecourtsindia.com/api (a private company, not the government).
2. In Vercel, add it as `ECOURTS_API_KEY` for Production, then redeploy.
3. In the app, open Settings and turn on **Automatic court dates**.

CNR numbers, and the names typed in a search, are sent to that company. By its price list in December 2026 a check costs about ₹1.65 + GST and a search ₹0.60 + GST. At most 20 cases are checked in an evening, and a date typed by hand is never replaced without a tap.

## Updating the live app

The code lives in madhavgopalgargadvocate/casediary. While that repository is private, Vercel's free plan accepts only the account owner's commits. So put each change in a pull request, and merge it from the madhavgopalgargadvocate account with **Create a merge commit** (not squash or rebase, which keep the other author). The app updates by itself about half a minute later.

## Good to know

- `STAFF_PIN` is the first staff PIN (optional), kept the same way as `APP_PIN`.
- An open app checks for a new version whenever it comes back to the front, so the Home Screen icon never has to be added again.
- `APP_PIN` is the first PIN. Once it is changed in Settings, the new one is kept (hashed) in the database.
- Forgotten PIN: run `update settings set pin_hash = null` in the Neon SQL editor. `APP_PIN` then works again.
- Five wrong PINs lock the PIN screen for 15 minutes.
- Deleted files are erased after 30 days, by the same 8 pm job (`vercel.json`).
- Deleted entries are only hidden (`deleted_at`), and can be restored from Settings.
- `npm run build`, then `npm run test:e2e`, tests the whole app in Chrome on a separate throwaway database.
