# Free daily price download (Cloudflare relay, no card needed)

**What it is.** The government price API refuses GitHub's servers. This small relay lives on
Cloudflare's free plan and is pinned to the data centre nearest Mumbai, so the government site sees
an Indian address. Each day GitHub asks the relay for the prices and then cleans, analyses and
publishes them as before. Cloudflare's free plan allows 100,000 requests a day; this uses about 20.
It does not expire and needs only an email address.

**Test before you invest effort.** Steps 1 to 5 use a dummy price key. Step 5 tells you whether
the government site answers through the relay. Only if it does, do step 6 (the real key, which needs
someone in India or an India VPN).

## 1. Cloudflare account
1. Go to dash.cloudflare.com/sign-up and register with your email. No card.
2. Left menu > **Workers & Pages**. If it asks you to choose a name for your `workers.dev` address, pick something short, for example `siddhu-kathir`. Write the name down.

## 2. Two things GitHub needs from Cloudflare
1. **Account ID.** On the Workers & Pages page, the right-hand side shows **Account ID**. Copy it.
2. **API token.** Top right profile icon > My Profile > **API Tokens** > Create Token > find the template **Edit Cloudflare Workers** > Use template. Under Account Resources choose your account, under Zone Resources choose **All zones** > Continue > Create Token. Copy the token now; Cloudflare shows it once.

## 3. Four secrets in your GitHub repo
Repo `kathir` > Settings > Secrets and variables > Actions > New repository secret. Create:

| Name | Value |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | the Account ID from step 2 |
| `CLOUDFLARE_API_TOKEN` | the token from step 2 |
| `KATHIR_PROXY_TOKEN` | a password you invent: 30 or more random letters and numbers, no spaces. Keep a copy |
| `DATA_GOV_API_KEY` | for now just the word `test` |

## 4. Upload and deploy
1. Upload the new files from the zip to the repo (Add file > Upload files): the `cloudflare` folder, the `scripts` and `tests` folders, and `README.md`.
2. Create or replace the three workflow files in `.github/workflows/` with the ones in the zip: `update.yml`, `deploy-worker.yml`, `list-commodities.yml` (open each one in the repo, pencil icon, paste, commit; for a new one use Add file > Create new file and type the full path as the name).
3. Actions tab > **Deploy price relay** > Run workflow. Wait for the green tick. Open the run, open the deploy step: near the end it prints the relay address, like `https://kathir-proxy.siddhu-kathir.workers.dev`. Copy it.
   If the run fails, copy the red error text to Claude.

## 5. The test
Open this in Brave (replace the two parts):

`https://kathir-proxy.YOURNAME.workers.dev/probe?k=YOUR_PASSWORD`

You get a short report. Send it to Claude. What to look for:
- `relay.colo` should be `BOM` (Mumbai), `MAA` (Chennai), `DEL`, `HYD` or `BLR`. Anything else means the placement did not take effect.
- `data_gov_in.reachable: true` is the good result, even if the text says the key is invalid (the key is `test` for now).
- `reachable: false` with a timeout means the government site also blocks this route. Tell Claude; the next options are Oracle's free Mumbai server or the AWS route (which needs a card after 6 months).

## 6. Real key and go live (only after a good test)
1. Get your data.gov.in API key (the site opens only from India: ask someone there to register, or use a VPN set to India). Sign up, My Account, generate the key.
2. GitHub repo > Settings > Secrets > edit `DATA_GOV_API_KEY` and paste the real key. Add one more secret `KATHIR_PROXY_URL` with the relay address from step 4 (no slash at the end).
3. Actions > **Deploy price relay** > Run workflow (this hands the new key to the relay).
4. Actions > **List commodity names** > Run workflow. Open the run and send Claude the list it prints.
5. Actions > **Update prices** > Run workflow. The site gets its first real prices. After that it runs by itself every evening.

## Good to know
- The key lives only inside Cloudflare's secret store. The GitHub password (`KATHIR_PROXY_TOKEN`) only lets someone read Tamil Nadu prices through the relay; to change it, edit the secret and run Deploy again.
- GitHub switches off scheduled runs after 60 days with no activity in the repo. The daily data commit counts as activity, so this should not happen.
