# AptHunt

A personal NYC apartment-hunting tracker. It does five things:

- **Track listings from any site.** Use the Chrome extension or paste a link.
- **Agent emails under each apartment.** Gmail is pulled in, each thread is matched to the right listing, and you reply from the app.
- **Map** of every listing, your office and the subway lines.
- **Commute** to your office: which trains, the walk to the station, transfers and total time.
- **NYC details.** Net-effective rent, FARE Act broker fees, move-in cost, building violations, 311 heat complaints and bedbug filings.

Built with Next.js 16, shadcn/ui (Base UI), mapcn (MapLibre), Drizzle and Postgres, and Better Auth.

## Local development

```bash
npm install
cp .env.example .env.local        # fill in values; see below
createdb apt_hunt                 # any Postgres works; Neon for production
npm run db:push                   # create tables
npm run dev                       # http://localhost:3000
```

**Optional:**
- Set `AUTH_DEV_BYPASS=1` in `.env.local` to skip Google sign-in while developing. Production ignores it.
- Run `npm run seed:demo` to load three demo listings. Remove them with `npm run seed:demo -- --clear`.

**Checks:** `npm test` runs the parsers, matcher and commute tests. `npm run lint` and `npm run build` should both pass.

## Setup (one time)

### 1. Google Cloud (sign-in, Gmail, commute)

1. Create a project at console.cloud.google.com.
2. **APIs & Services → Library:** enable the **Gmail API**, the **Routes API** and the **Geocoding API**.
3. **Google Auth Platform → Audience:** choose **Personal**. A personal app needs no verification, shows no "unverified app" screen, and its tokens don't expire after 7 days.
   - If Personal mode won't allow the Gmail scopes, use **External** and click **Publish app** instead. You'll see the "unverified" screen once, and tokens still last.
4. **Clients → Create client → Web application.** Add these authorized redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://<your-app>.vercel.app/api/auth/callback/google`

   Copy the client ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
5. **Credentials → Create API key** for `GOOGLE_MAPS_API_KEY`:
   - Restrict it to the Routes API and the Geocoding API.
   - Billing must be enabled, but personal use stays inside the free monthly quota (10,000 route requests). Set a quota cap and a budget alert anyway.

### 2. Vercel

1. Import the repo into Vercel.
2. **Storage:** add **Neon Postgres** (this sets `DATABASE_URL`) and a **Blob** store (sets `BLOB_READ_WRITE_TOKEN`).
3. Add the remaining environment variables from `.env.example`:
   - `BETTER_AUTH_URL=https://<your-app>.vercel.app`
   - `BETTER_AUTH_SECRET`
   - `ALLOWED_EMAIL`: your Gmail address; comma-separate to add a roommate
   - `GOOGLE_*`
   - `CRON_SECRET`
4. Create the tables in Neon: `DATABASE_URL="<neon url>" npm run db:migrate`
5. Deploy. `vercel.json` schedules a daily backstop Gmail sync. While the app is open it also syncs every 3 minutes.

### 3. Chrome extension

```bash
cd extension && npm install && npm run build
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose `extension/.output/chrome-mv3`.
3. In AptHunt, go to **Settings → Chrome extension** and generate a token.
4. Open the extension and enter the app URL and the token.

On a StreetEasy, Zillow or any other listing page, click the AptHunt icon, then **Save to AptHunt**. The toolbar shows ✓ on listings you've already saved.

## How it works

### Adding listings (`lib/ingest`)
- The extension sends the rendered page from your own browser. That gets around StreetEasy's bot blocking.
- Details are read in this order: site adapter, then JSON-LD, then Open Graph tags, then text patterns ("no fee", "net effective", "1 month free" and so on).
- A pasted link is fetched on the server. If the site blocks the fetch, AptHunt saves a stub with the address taken from the URL.
- After saving, the app:
  - geocodes the address with NYC GeoSearch (which also gives the building's BBL and BIN);
  - copies the photos to Blob;
  - finds the nearest subway stations;
  - computes the commute;
  - pulls the building's HPD violations, 311 heat complaints and bedbug filings.

### Email matching (`lib/email/match.ts`)

Each thread is scored against your listings:

| Signal | Score |
|---|---|
| Links to the listing | 95 |
| Same building and same unit | 90 |
| The listing's agent | 70 |
| Same building, unit not mentioned | 60 |

- A score of 80 or more that leads the next listing by 15 points links the thread automatically.
- Scores from 50 to 79 go to **Inbox → Needs review**.
- Confirming a link saves the sender as that listing's agent, so their future emails match automatically.
- Replies go out from Gmail in the same thread, addressed to the agent's Reply-To address so StreetEasy's relay works.

### Commute (`lib/commute`)
- Uses Google Routes with transit, arriving at each place's arrive-by time on the next Tuesday–Thursday.
- Results are cached for 30 days and recomputed when the listing's or the office's location changes.
- Nearby stations come from the MTA open data in `data/`. Refresh it with `npm run seed:transit`.
# apt-hunt
