# கதிர் · Kathir - Crop prices & weather (Tamil Nadu)

A free website for farmers: today's mandi price, a helper for bargaining with brokers, a
"sell now or wait?" hint (with an honest back-test), price history, a seasonal pattern,
an 8-week likely range, and a 7-day weather forecast by pincode. English and Tamil.
Starts with coconut; copra, turmeric, banana, paddy and groundnut are already set up.

Prices refresh once a day by themselves (GitHub Actions). The site is static, so hosting is free.

> **Status:** built overnight without access to the live price service, so the live download
> has **not been tested**. The analysis, the website and the daily job are tested only on
> made-up data. Follow the checks in step 4 the first time.

## Important: the price API blocks GitHub's servers

The government price API (data.gov.in) refuses connections from GitHub. The download therefore goes
through a small free relay on Cloudflare pinned to Mumbai (`cloudflare/worker.js`); GitHub Actions
calls it once a day and does everything else. Setup: `cloudflare/SETUP.md`. An alternative that runs
inside AWS Lambda is kept in `aws/` (it needs a card after the first 6 months).

## One-time setup (about 15 minutes)

1. **Get a free API key.** Sign up at https://data.gov.in, open "My Account" and create an API key.
2. **Add it to GitHub.** In your repository: Settings > Secrets and variables > Actions >
   "New repository secret". Name `DATA_GOV_API_KEY`, value = your key.
3. **Turn on the website.** Settings > Pages > "Deploy from a branch" > branch `main`, folder `/docs` > Save.
   The address will be `https://<your-user>.github.io/<repo-name>/`.
4. **First run and checks.** Go to the Actions tab > "Update prices daily" > "Run workflow".
   Open the run and read the "Download today's prices" step:
   - It should say how many rows were fetched per crop. If a crop says "no rows returned", the
     commodity name in `config/crops.json` does not match the government's spelling.
     To list the real names, run locally `DATA_GOV_API_KEY=... python scripts/fetch_daily.py --discover`.
   - If the whole step fails with a 404 or "no records", the dataset id has changed. Find the
     current "Current Daily Price of Various Commodities from Various Markets (Mandi)" resource on
     data.gov.in and put its id in Settings > Secrets and variables > Actions > Variables >
     `DATA_GOV_RESOURCE_ID`.
   - **Check the unit for coconut.** The code assumes prices are rupees per quintal (100 kg), as
     Agmarknet states. If some markets report coconut per 100 or 1000 nuts, they will look wrong
     or be dropped by the plausibility range. Compare one market with a broker's quote.
5. After the run turns green, open the site. A banner tells you if prices are old.

GitHub pauses scheduled jobs in a repository with no activity for 60 days. If the site goes stale,
open the Actions tab and re-enable the workflow.

## Getting 4-5 years of history

The daily service only gives recent prices, so the seasonal pattern and the back-test start
empty and fill up over time. To get history sooner, download past price files for your markets
(for example from the Agmarknet website or the CEDA / Ashoka University agricultural market data
portal; check their terms before publishing data you did not collect) and save them as CSV in
`data/history_import/coconut/` (or another crop's folder). The next daily run imports them.
Column names are matched flexibly (date, market, min/max/modal price, arrivals). Prices must be per quintal.

## Adding a crop

Copy an entry in `config/crops.json`: give it an `id`, the government's commodity name(s), English and
Tamil labels, and a plausible price range (rupees per quintal; anything outside is treated as an error).

## What each part does

- `scripts/fetch_daily.py` downloads today's prices into `data/raw/<crop>.csv`.
- `scripts/import_history.py` loads history CSVs.
- `scripts/clean.py` fixes per-kg vs per-quintal slips, swapped min/max and duplicates, and removes one-day spikes.
- `scripts/analyze.py` writes `docs/data/*.json`: statistics, seasonal index, 8-week range, signal, back-test.
- `docs/` is the website. `?demo=1` shows it with made-up numbers (always with a warning banner).
- `tests/` run with `python -m pytest tests`.

## How the sell-or-wait hint works (and its limits)

It adds up four simple clues: the price trend of the last 2 weeks, the price against its 90-day
average, the usual change next month in past years, and this week's arrivals against normal.
The site then replays the same rule on past data (using only information available at the time)
and tells you plainly if it beat chance. It is deliberately strict: with few cases it says
"no reliable edge". Mandi prices are sticky, so waiting one or two days rarely changes much.
This is a statistical guide, not advice or a guarantee.
Not included yet: import/export data, weather-driven crop adjustments, weekly benchmark prices.

## Tamil text

The Tamil wording was written by an AI and has not been reviewed by a native speaker. Edit it in
`docs/i18n.js` (the `ta` block).

## Not done yet

Farm map with boundary, farm diary, crop-specific water advice, a morning summary message,
import/export and other market data.
