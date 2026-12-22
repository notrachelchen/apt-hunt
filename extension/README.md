# AptHunt Chrome extension

Saves the listing page you're looking at to AptHunt. It reads the page in your browser, so sites that block servers (StreetEasy, Zillow) still work.

```bash
npm install
npm run build      # load .output/chrome-mv3 via chrome://extensions → Load unpacked
npm run dev        # development build with hot reload
```

Configure it from the popup: enter your AptHunt URL and an API token (AptHunt → Settings → Chrome extension).

The UI components in `components/ui` are the same shadcn/ui components the app uses.
