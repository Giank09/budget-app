# Our Budget

A private budgeting app for two people. All data stays on the device.

## Run it on your computer

1. Install Node.js (the "LTS" version) from https://nodejs.org — accept all the defaults.
2. Open a terminal in this folder (Windows: open the folder in File Explorer, click the address bar, type `cmd`, press Enter).
3. The first time only, type `npm install` and press Enter. Wait until it finishes.
4. Type `npm run dev` and press Enter.
5. Open the address it shows (usually http://localhost:5173) in Chrome or Edge.
6. To stop the app, click in the terminal and press Ctrl + C.

## Where things are

- `src/db/` – the local database (what gets saved) and the example categories
- `src/screens/` – one file per screen (Home, Budget, Transactions, Goals, Settings, Setup)
- `src/components/` – shared pieces like the tab bar/sidebar and cards
- `src/lib/` – small helpers (money formatting, dates, dark mode, storage)

## Try the installable version on your computer

`npm run dev` is for building. To try the real offline app locally:

1. `npm run build`
2. `npm run preview`
3. Open the address it shows in Edge or Chrome and click the "Install" icon in the address bar.

## Publishing

Every push to the `main` branch on GitHub publishes the app to GitHub Pages
(see `.github/workflows/deploy.yml`). Only the app's files go online; budget data stays on each device.
