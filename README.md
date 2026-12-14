# UserDB

A local Minecraft Java player lookup with live profiles, skin rendering, cape libraries, public name/skin records, and optional DonutSMP stats.

## Run it

```powershell
npm install
Copy-Item .env.example .env
npm start
```

Open `http://localhost:3000`.

## DonutSMP stats

The official DonutSMP API is no longer available. UserDB supports the third-party DonutStats API without exposing the key in the browser. Create an API key at `https://donutstats.cc`, then set it in `.env`:

```env
DONUTSTATS_API_KEY=your_key_here
```

Restart the server after changing `.env`.

