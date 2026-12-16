# Setting up bank linking (Phase 7)

This guide gets **test banks** working first. Nothing real is connected until Part C, so mistakes cost nothing.
Plan on about an hour. You need a computer with a web browser.

Never paste your Plaid secret or your passphrase into a chat, an email, a screenshot or a file in this repo.

---

## Part A: Plaid account (about 15 minutes)

1. Go to **https://dashboard.plaid.com/signup** and create an account with your email.
2. When asked about a plan, pick the free **Trial** plan. Plaid will ask you to verify your identity and to accept its agreement. No business is needed.
   - Most sign-ups are approved right away. If yours is flagged, Plaid emails you within 2 to 3 business days. Test banks (Sandbox) usually work before that.
3. In the Plaid dashboard, open **Developers → Keys**.
4. Leave this tab open. You'll copy two things from it in Part B:
   - **client_id**
   - the **Sandbox** secret (not Production yet)

## Part B: Cloudflare server (about 20 minutes)

### B1. Create the server

1. Go to **https://dash.cloudflare.com/sign-up** and create a free account.
2. In the left menu, open **Workers & Pages** (it may be under **Compute**), then **Create application**.
3. Pick the **Hello World** starter. Name it `budget-bank`. Click **Deploy**.
4. When it's done, click **Edit code** (top right).
5. Delete everything in the code editor. Open [`server/worker.js`](./worker.js) on GitHub, click the **Copy raw file** button, and paste it into the editor.
6. Click **Deploy** (top right).
7. Write down the server's address. It looks like `https://budget-bank.YOUR-NAME.workers.dev`.

### B2. Add the settings

In the Worker's page, open **Settings → Variables and Secrets**. Click **Add** once for each row below.
For rows marked *Secret*, change the **Type** to **Secret** so the value is hidden.

| Name | Type | Value |
| --- | --- | --- |
| `PLAID_CLIENT_ID` | Secret | your client_id from Plaid |
| `PLAID_SECRET` | Secret | your **Sandbox** secret from Plaid |
| `PLAID_ENV` | Text | `sandbox` |
| `APP_PASSPHRASE` | Secret | 6 random words you make up, e.g. `pickle orbit lantern velvet cactus ninety` (don't use this example) |
| `TOKEN_KEY` | Secret | a *different* long random string, e.g. 8 more random words |

Click **Deploy** (or **Save**) when you're done.

- **Write down `APP_PASSPHRASE`** somewhere safe, like your phone's password manager. You'll type it into the app on each device.
- **Never change `TOKEN_KEY`** later. If it changes, every linked bank must be linked again (and real banks would use new slots).

### B3. Tell me the server address

Send me the address from step B1.7 (just the address, not the passphrase). I'll put it into the app so you only need to type the passphrase on each device.

## Part B test: fake bank

1. Open the app, go to **Settings → Linked banks**.
2. Enter the server address (if it isn't filled in) and your passphrase. Tap **Save and test**. It should say **Connected · test mode**.
3. Tap **+ Link a bank**, pick whose bank it is, then **Continue to Plaid**.
4. In Plaid's window, pick any bank (e.g. "First Platypus Bank") and log in with:
   - username: `user_good`
   - password: `pass_good`
   - if asked for a code: `1234`
5. You should see "Added … new transactions". Check the **Transactions** tab: bank ones have a 🏦 at the end of their grey line.
6. Remove the test bank when you're done looking (test banks don't use any of your 10 free slots).

## Part C: real banks (when Part B works)

1. In Plaid, open **Developers → Keys** and copy the **Production** secret.
2. In Cloudflare, change `PLAID_SECRET` to the Production secret and `PLAID_ENV` to `production`. Deploy.
3. Optional but recommended for the installed iPhone app: in Plaid, open **Developers → API → Allowed redirect URIs** and add
   `https://giank09.github.io/budget-app/`. Then in Cloudflare add a Text setting `REDIRECT_URI` with that same address. This lets banks like Chase send you back to the app after you approve on their website.
4. In the app, the server card now says **Connected · real banks**. Link **one** real bank first and check the transactions look right.

### Rules for your 10 free slots

- One slot = one login at one bank. Your Chase and your girlfriend's Chase are two slots.
- **Removing a bank does not give its slot back.** Linking the same bank again uses a new one.
- When a bank stops working, tap **Reconnect** on it. Reconnecting reuses the same slot.
- To get the same bank on a second device (e.g. your iPad), don't link it again: export a backup on the first device and import it on the second.

## Part D: syncing your two phones (about 10 minutes)

This lets both phones share one budget. The server stores each phone's changes in a free
Cloudflare database, locked with your passphrase before they leave the phone.

### D1. Create the database

1. In the Cloudflare dashboard, open **Storage & Databases → D1 SQL database** (or search "D1" at the top).
2. Click **Create Database**. Name it `budget-sync`. Leave the location as it is. Click **Create**.

### D2. Connect it to your server

1. Open **Workers & Pages** and click your `budget-bank` Worker.
2. Open the **Bindings** tab and click **Add binding**.
3. Choose **D1 database**, then **Add binding**.
4. **Variable name**: `DB` (capital letters, exactly). **D1 database**: `budget-sync`. Click **Add binding**.

### D3. Update the server code

1. Still on the `budget-bank` Worker, click **Edit code**.
2. Delete everything in the editor. Open [`server/worker.js`](./worker.js) on GitHub, click **Copy raw file**, and paste it in.
3. Click **Deploy**.

### D4. Turn sync on

1. **First phone** (the one with the most data): open the app → **Settings → Sync both phones**, type the
   passphrase (the same `APP_PASSPHRASE`), tap **Turn on sync**.
2. **Second phone**: same thing. If the second phone has never been set up, tap
   **"Already using the app on your partner's phone? Join it"** on the welcome screen instead.

Nothing is deleted when a phone turns sync on: its data is merged with what's already shared.
Categories with the same name become one. If both phones had typed the same expense by hand
before syncing, you'll see it twice: just delete one.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| "Wrong passphrase" | The passphrase in the app doesn't match `APP_PASSPHRASE` in Cloudflare. Spaces and capital letters count. |
| "The server is missing these settings: …" | Add the named setting in Cloudflare (Part B2), then deploy. |
| "Couldn't reach your server" | Check the server address, and that you're online. |
| "…can't be unlocked by this server. Was TOKEN_KEY changed?" | `TOKEN_KEY` was changed or the bank was linked on a different server. Put the old `TOKEN_KEY` back, or remove and re-link the bank. |
| "Syncing is not set up on the server yet" | Do Part D1 and D2. The binding's name must be exactly `DB`. |
| "Your server needs its update for syncing" | Do Part D3. |
| A bank shows "needs you to log in again" | Tap **Reconnect**. Most US banks ask for this once a year. |
| Plaid's window doesn't open in the installed iPhone app | Do Part C step 3. Or link in Safari, then move it into the app with a backup file. |
